import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import {
  AttendanceRecord,
  AttendanceStatus,
  CheckinSession,
  CheckinViolation,
  Prisma,
  SessionStatus,
  ViolationType,
} from '@prisma/client';
import { AppError } from '../middleware/errorHandler';
import { batchByKey } from '../utils/request-batch';
import { lockScanSession, ScanRecord, ScanSession, ScanUpdate, writeScans } from './checkin-storage';
import { WarningService } from './warning.service';

import { ATTENDANCE_TRANSACTION, QR_ABSENCE_NOTE } from './attendance-rules';

const warningService = new WarningService();

const CHECKIN_NOTE = 'Điểm danh QR/OTP hợp lệ';
const FLAGGED_NOTE_PREFIX = '[CỜ VI PHẠM] ';
const APPROVED_NOTE = 'Giảng viên đã xác nhận hợp lệ sau cảnh báo vi phạm';
const REJECTED_NOTE = 'Hủy điểm danh do vi phạm IP/GPS';

type AttendanceSnapshot = Pick<
  AttendanceRecord,
  'status' | 'note' | 'isFlagged' | 'checkinIp' | 'checkinLat' | 'checkinLng' | 'deviceHash'
> & { markedAt: string };

type AttendanceChanges = {
  includesLegacyRecords?: boolean;
  records: Record<string, { submittedAt: string; previous: AttendanceSnapshot | null }>;
};

function getAttendanceChanges(value: Prisma.JsonValue): AttendanceChanges {
  return (value as AttendanceChanges | null) ?? {
    includesLegacyRecords: true,
    records: {},
  };
}

function legacyCheckinRecords(session: CheckinSession): Prisma.AttendanceRecordWhereInput {
  return {
    sessionId: session.sessionId,
    checkinIp: { not: null },
    markedAt: { gte: session.createdAt, lte: session.expiresAt },
    OR: [
      { note: { in: [CHECKIN_NOTE, APPROVED_NOTE, REJECTED_NOTE] } },
      { note: { startsWith: FLAGGED_NOTE_PREFIX } },
    ],
  };
}

// Serialize closing, submissions, and violation decisions for the same QR session.
async function lockCheckinSession(tx: Prisma.TransactionClient, id: string) {
  const [session] = await tx.$queryRaw<Array<{ isActive: boolean; attendanceChanges: Prisma.JsonValue }>>`
    SELECT is_active AS "isActive", attendance_changes AS "attendanceChanges"
    FROM checkin_sessions WHERE id = ${id} FOR UPDATE
  `;
  return session;
}

async function discardCheckinAttendance(tx: Prisma.TransactionClient, session: CheckinSession) {
  const changes = getAttendanceChanges(session.attendanceChanges);
  const newRecords: Prisma.AttendanceRecordWhereInput[] = [];
  for (const [studentId, { submittedAt, previous }] of Object.entries(changes.records)) {
    // A later manual edit or leave approval supersedes the QR submission.
    const where = { sessionId: session.sessionId, studentId, markedAt: new Date(submittedAt) };
    if (previous) {
      await tx.attendanceRecord.updateMany({
        where,
        data: { ...previous, markedAt: new Date(previous.markedAt) },
      });
    } else {
      newRecords.push(where);
    }
  }

  if (changes.includesLegacyRecords) {
    newRecords.push({
      ...legacyCheckinRecords(session),
      studentId: { notIn: Object.keys(changes.records) },
    });
  }
  if (newRecords.length > 0) {
    await tx.attendanceRecord.deleteMany({ where: { OR: newRecords } });
  }
  await tx.checkinViolation.deleteMany({ where: { checkinSessionId: session.id } });
}

function recordCheckinChange(
  session: ScanSession, changes: AttendanceChanges, studentId: string,
  old: AttendanceRecord | undefined, submittedAt: Date
) {
  const change = changes.records[studentId];
  let previous = change?.previous ?? null;
  if (old && old.markedAt.toISOString() !== change?.submittedAt) {
    const { status, note, isFlagged, checkinIp, checkinLat, checkinLng, deviceHash, markedAt } = old;
    const legacy = changes.includesLegacyRecords && !change && checkinIp !== null &&
      markedAt >= session.createdAt && markedAt <= session.expiresAt &&
      (note?.startsWith(FLAGGED_NOTE_PREFIX) || [CHECKIN_NOTE, APPROVED_NOTE, REJECTED_NOTE].includes(note ?? ''));
    if (!legacy) {
      previous = { status, note, isFlagged, checkinIp, checkinLat, checkinLng, deviceHash, markedAt: markedAt.toISOString() };
    }
  }
  changes.records[studentId] = { submittedAt: submittedAt.toISOString(), previous };
}

/**
 * Tính khoảng cách giữa 2 tọa độ GPS theo công thức Haversine (đơn vị: mét)
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Bán kính Trái Đất (mét)
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Sinh mã OTP 6 chữ số động theo khung thời gian (rotationSeconds)
 */
export function generateRotatingOtp(
  secretSeed: string,
  rotationSeconds: number,
  timestampMs = Date.now()
): { otp: string; slot: number; secondsRemaining: number } {
  const slot = Math.floor(timestampMs / (rotationSeconds * 1000));
  const hmac = crypto
    .createHmac('sha256', secretSeed)
    .update(String(slot))
    .digest('hex');
  const numeric = parseInt(hmac.substring(0, 8), 16) % 1000000;
  const otp = String(numeric).padStart(6, '0');
  const elapsedInSlot = Math.floor((timestampMs / 1000) % rotationSeconds);
  const secondsRemaining = Math.max(1, rotationSeconds - elapsedInSlot);
  return { otp, slot, secondsRemaining };
}

export function verifyRotatingOtp(
  secretSeed: string,
  rotationSeconds: number,
  providedOtp: string,
  timestampMs = Date.now()
): boolean {
  const clean = providedOtp.trim();
  if (!/^\d{6}$/.test(clean)) return false;

  const current = generateRotatingOtp(secretSeed, rotationSeconds, timestampMs);
  if (current.otp === clean) return true;

  // Cho phép độ trễ 1 chu kỳ trước đó (tránh lỗi khi SV bấm gửi đúng giây đổi mã)
  const prev = generateRotatingOtp(
    secretSeed,
    rotationSeconds,
    timestampMs - rotationSeconds * 1000
  );
  return prev.otp === clean;
}

type ScanInput = {
  checkinSessionId?: string;
  otp: string;
  lat?: number | null;
  lng?: number | null;
  deviceHash?: string;
  ipAddress: string;
};
type Scan = { studentId: string; input: ScanInput; receivedAt: number };
type Owner = { studentCode: string; fullName: string };
type ScanResult = {
  checkedIn: true;
  checkinSessionId: string;
  status: AttendanceStatus;
  isFlagged: boolean;
  distanceMeters: number | null;
  sectionCode: string;
  courseName: string;
  sessionNumber: number;
  violations: CheckinViolation[];
  studentAlert: string | null;
};

function invalidCode() {
  return new AppError('Mã OTP/QR không hợp lệ hoặc không có phiên điểm danh nào đang mở cho lớp của bạn.', 400, 'INVALID_CHECKIN_CODE');
}

// Khi chỉ nhập OTP, tìm phiên theo lớp đã đăng ký. Luôn kiểm tra lại bên trong giao dịch.
const locateSession = batchByKey<Scan, string>(25, async (_, scans) => {
  const ids = scans.map(s => s.studentId);
  const sessions = await prisma.checkinSession.findMany({
    where: {
      isActive: true, expiresAt: { gt: new Date() },
      session: { classSection: { enrollments: { some: { studentId: { in: ids } } } } },
    },
    select: {
      id: true, secretSeed: true, rotationSeconds: true,
      session: { select: { classSection: { select: {
        enrollments: { where: { studentId: { in: ids } }, select: { studentId: true } },
      } } } },
    },
  });
  return scans.map(({ studentId, input, receivedAt }) => sessions.find(s =>
    s.session.classSection.enrollments.some(e => e.studentId === studentId) &&
    verifyRotatingOtp(s.secretSeed, s.rotationSeconds, input.otp, receivedAt)
  )?.id ?? invalidCode());
});

class Owners {
  private index = new Map<string, Map<string, Owner>>();

  add(key: string | null, studentId: string, owner: Owner) {
    if (!key) return;
    if (!this.index.has(key)) this.index.set(key, new Map());
    this.index.get(key)!.set(studentId, owner);
  }

  remove(key: string | null, studentId: string) {
    if (key) this.index.get(key)?.delete(studentId);
  }

  other(key: string | undefined, studentId: string) {
    if (!key) return;
    for (const [id, owner] of this.index.get(key) ?? []) {
      if (id !== studentId) return owner;
    }
  }
}

function checkViolations(session: ScanSession, scan: Scan, devices: Owners, ips: Owners) {
  const { input, studentId } = scan;
  const violations: Prisma.CheckinViolationCreateManyInput[] = [];
  const add = (violationType: ViolationType, details: string, distanceMeters?: number) =>
    violations.push({
      checkinSessionId: session.id, sessionId: session.sessionId, studentId, violationType,
      details, distanceMeters, ipAddress: input.ipAddress, deviceHash: input.deviceHash || null,
      lat: input.lat ?? null, lng: input.lng ?? null,
    });
  let distanceMeters: number | null = null;
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    distanceMeters = calculateDistanceMeters(session.centerLat, session.centerLng, input.lat, input.lng);
    if (distanceMeters > session.radiusMeters) {
      add(ViolationType.GPS_OUT_OF_RANGE,
        `Vị trí GPS cách lớp học ${distanceMeters}m (vượt quá bán kính cho phép ${session.radiusMeters}m).`, distanceMeters);
    }
  } else {
    add(ViolationType.GPS_OUT_OF_RANGE, 'Không thu thập được tọa độ GPS từ thiết bị khi điểm danh.');
  }
  const device = devices.other(input.deviceHash, studentId);
  if (device) add(ViolationType.DUPLICATE_DEVICE,
    `Phát hiện điểm danh hộ: Trùng thiết bị với tài khoản ${device.studentCode} (${device.fullName}).`);
  const ip = session.checkIpEnabled && ips.other(input.ipAddress, studentId);
  if (ip) add(ViolationType.DUPLICATE_IP,
    `Cảnh báo trùng địa chỉ IP (${input.ipAddress}) với tài khoản ${ip.studentCode} (${ip.fullName}).`);
  return { violations, distanceMeters };
}

async function saveScans(tx: Prisma.TransactionClient, id: string, scans: Scan[]) {
  const session = await lockScanSession(tx, id);
  if (!session) throw invalidCode();
  const submittedAt = new Date();
  if (!session.isActive || submittedAt >= session.expiresAt) {
    throw new AppError('Phiên điểm danh đã đóng hoặc đã hết thời gian.', 400, 'CHECKIN_EXPIRED');
  }

  const ids = scans.map(s => s.studentId);
  const student = { select: { studentCode: true, fullName: true } };
  const roster = await tx.enrollment.findMany({
    where: { classSectionId: session.classSectionId, studentId: { in: ids } },
    select: { studentId: true, student },
  });
  const members = new Map(roster.map(r => [r.studentId, r.student]));
  const filters: Prisma.AttendanceRecordWhereInput[] = [
    { studentId: { in: ids } },
    { deviceHash: { in: scans.flatMap(s => s.input.deviceHash ? [s.input.deviceHash] : []) } },
  ];
  if (session.checkIpEnabled) filters.push({ checkinIp: { in: scans.map(s => s.input.ipAddress) } });
  const existing = await tx.attendanceRecord.findMany({
    where: { sessionId: session.sessionId, OR: filters }, include: { student },
  });
  const previous = new Map(existing.map(r => [r.studentId, r]));
  const devices = new Owners(), ips = new Owners();
  for (const row of existing) {
    devices.add(row.deviceHash, row.studentId, row.student);
    ips.add(row.checkinIp, row.studentId, row.student);
  }
  const changes = getAttendanceChanges(session.attendanceChanges);
  const accepted = new Set<string>();
  const inserts: ScanRecord[] = [], updates: ScanUpdate[] = [];
  const flags: Prisma.CheckinViolationCreateManyInput[] = [];
  const results = scans.map((scan): ScanResult | AppError => {
    const { studentId, input, receivedAt } = scan;
    const owner = members.get(studentId);
    if (!owner) return new AppError('Bạn không thuộc danh sách sinh viên của lớp học phần này.', 403, 'NOT_ENROLLED');
    if (!verifyRotatingOtp(session.secretSeed, session.rotationSeconds, input.otp, receivedAt)) {
      return new AppError('Mã QR / OTP đã hết hạn hoặc không chính xác. Vui lòng quét/nhập mã mới nhất trên màn chiếu.', 400, 'OTP_EXPIRED_OR_INVALID');
    }
    const old = previous.get(studentId);
    if (accepted.has(studentId) || old?.status === 'PRESENT' || old?.status === 'LATE') {
      return new AppError('Bạn đã điểm danh thành công cho buổi học này rồi.', 409, 'ALREADY_CHECKED_IN');
    }
    const { violations, distanceMeters } = checkViolations(session, scan, devices, ips);
    const isFlagged = violations.length > 0;
    const status = receivedAt - session.createdAt.getTime() > session.lateAfterMinutes * 60_000
      ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;
    const record: ScanRecord = {
      studentId, sessionId: session.sessionId, status, isFlagged, markedAt: submittedAt,
      note: isFlagged ? FLAGGED_NOTE_PREFIX + violations.map(v => v.details).join(' | ') : CHECKIN_NOTE,
      checkinIp: input.ipAddress, deviceHash: input.deviceHash || null,
      checkinLat: input.lat ?? null, checkinLng: input.lng ?? null,
    };
    recordCheckinChange(session, changes, studentId, old, submittedAt);
    if (old) {
      updates.push({ ...record, id: old.id, previousTime: old.markedAt });
      devices.remove(old.deviceHash, studentId);
      ips.remove(old.checkinIp, studentId);
    } else inserts.push(record);
    accepted.add(studentId);
    devices.add(record.deviceHash, studentId, owner);
    ips.add(record.checkinIp, studentId, owner);
    flags.push(...violations);
    return {
      checkedIn: true, checkinSessionId: id, status, isFlagged, distanceMeters,
      sectionCode: session.sectionCode, courseName: session.courseName,
      sessionNumber: session.sessionNumber, violations: [],
      studentAlert: isFlagged ? 'CẢNH BÁO VI PHẠM ĐIỂM DANH: Hệ thống đã ghi nhận tạm nhưng gắn cờ vi phạm và gửi thông báo về giảng viên (' +
        violations.map(v => v.details).join(' | ') + ').' : null,
    };
  });
  if (!accepted.size) return results;
  await writeScans(tx, inserts, updates);
  await tx.checkinSession.update({ where: { id }, data: { attendanceChanges: changes }, select: { id: true } });
  if (flags.length) {
    const saved = await tx.checkinViolation.createManyAndReturn({ data: flags });
    const byStudent = new Map<string, CheckinViolation[]>();
    for (const item of saved) {
      if (!byStudent.has(item.studentId)) byStudent.set(item.studentId, []);
      byStudent.get(item.studentId)!.push(item);
    }
    results.forEach((result, i) => {
      if (!(result instanceof AppError)) result.violations = byStudent.get(scans[i].studentId) ?? [];
    });
  }
  return results;
}

const submitScans = batchByKey<Scan, ScanResult>(60, (id, scans) =>
  prisma.$transaction(tx => saveScans(tx, id, scans), ATTENDANCE_TRANSACTION)
);

export class CheckinService {
  /**
   * Giảng viên mở phiên điểm danh QR/OTP cho 1 buổi học
   */
  async openCheckinSession(
    teacherId: string,
    role: string,
    input: {
      sessionId: string;
      durationMinutes?: number;
      lateAfterMinutes?: number;
      rotationSeconds?: number;
      centerLat?: number;
      centerLng?: number;
      radiusMeters?: number;
      checkIpEnabled?: boolean;
    }
  ) {
    const session = await prisma.attendanceSession.findUnique({
      where: { id: input.sessionId },
      include: { classSection: true },
    });

    if (!session) {
      throw new AppError('Không tìm thấy buổi học.', 404, 'SESSION_NOT_FOUND');
    }

    if (session.status === SessionStatus.CANCELLED) {
      throw new AppError('Buổi học này đã hủy/đổi lịch, không thể mở điểm danh.', 400, 'SESSION_CANCELLED');
    }

    if (
      role === 'TEACHER' &&
      session.classSection.teacherId !== teacherId &&
      session.substituteTeacherId !== teacherId
    ) {
      throw new AppError('Bạn không có quyền mở điểm danh cho lớp học phần này.', 403, 'FORBIDDEN');
    }

    const config = await prisma.warningRuleConfig.findFirst();
    const durationMinutes = input.durationMinutes ?? 15;
    const lateAfterMinutes = input.lateAfterMinutes ?? 10;
    const rotationSeconds = input.rotationSeconds ?? 45;
    const centerLat = input.centerLat ?? config?.campusLat ?? 10.87;
    const centerLng = input.centerLng ?? config?.campusLng ?? 106.803;
    const radiusMeters = input.radiusMeters ?? config?.campusRadiusMeters ?? 300;
    const checkIpEnabled = input.checkIpEnabled ?? true;

    // Đóng các phiên check-in cũ đang mở của buổi này (nếu có)
    await prisma.checkinSession.updateMany({
      where: { sessionId: input.sessionId, isActive: true },
      data: { isActive: false, attendanceChanges: Prisma.DbNull },
    });

    const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);
    const secretSeed = crypto.randomBytes(24).toString('hex');

    const checkinSession = await prisma.checkinSession.create({
      data: {
        sessionId: input.sessionId,
        teacherId: teacherId || session.classSection.teacherId,
        secretSeed,
        rotationSeconds,
        durationMinutes,
        lateAfterMinutes,
        centerLat,
        centerLng,
        radiusMeters,
        checkIpEnabled,
        isActive: true,
        attendanceChanges: { records: {} },
        expiresAt,
      },
    });

    // Cập nhật buổi học sang IN_PROGRESS nếu đang SCHEDULED
    if (session.status === SessionStatus.SCHEDULED) {
      await prisma.attendanceSession.update({
        where: { id: input.sessionId },
        data: { status: SessionStatus.IN_PROGRESS },
      });
    }

    return this.getLiveCheckinState(checkinSession.id);
  }

  /**
   * Lấy trạng thái realtime phiên điểm danh cho GV (QR/OTP hiện tại, SV đã điểm danh, cảnh báo vi phạm)
   */
  async getLiveCheckinState(checkinSessionId: string) {
    const cs = await prisma.checkinSession.findUnique({
      where: { id: checkinSessionId },
      include: {
        session: {
          include: {
            classSection: {
              include: {
                course: { select: { code: true, name: true } },
                enrollments: {
                  include: {
                    student: { select: { id: true, studentCode: true, fullName: true, className: true } },
                  },
                },
              },
            },
            records: {
              include: {
                student: { select: { id: true, studentCode: true, fullName: true, className: true } },
              },
              orderBy: { markedAt: 'desc' },
            },
          },
        },
        violations: {
          include: {
            student: { select: { id: true, studentCode: true, fullName: true, className: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!cs) {
      throw new AppError('Không tìm thấy phiên điểm danh.', 404, 'CHECKIN_SESSION_NOT_FOUND');
    }

    const now = Date.now();
    const isExpired = now > cs.expiresAt.getTime();
    const isActive = cs.isActive && !isExpired;
    const { otp, secondsRemaining } = generateRotatingOtp(cs.secretSeed, cs.rotationSeconds, now);

    const qrPayload = JSON.stringify({
      c: cs.id,
      o: otp,
    });

    return {
      id: cs.id,
      sessionId: cs.sessionId,
      isActive,
      isExpired,
      expiresAt: cs.expiresAt,
      rotationSeconds: cs.rotationSeconds,
      lateAfterMinutes: cs.lateAfterMinutes,
      centerLat: cs.centerLat,
      centerLng: cs.centerLng,
      radiusMeters: cs.radiusMeters,
      checkIpEnabled: cs.checkIpEnabled,
      currentOtp: isActive ? otp : null,
      secondsRemaining: isActive ? secondsRemaining : 0,
      qrPayload: isActive ? qrPayload : null,
      classInfo: {
        sectionCode: cs.session.classSection.sectionCode,
        courseCode: cs.session.classSection.course.code,
        courseName: cs.session.classSection.course.name,
        sessionNumber: cs.session.sessionNumber,
        sessionDate: cs.session.sessionDate,
        totalStudents: cs.session.classSection.enrollments.length,
      },
      checkedInCount: cs.session.records.filter(
        (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE
      ).length,
      records: cs.session.records,
      violations: cs.violations,
    };
  }

  async closeCheckinSession(
    checkinSessionId: string,
    markAbsentForMissing: boolean,
    teacherId: string,
    role: string
  ) {
    await prisma.$transaction(async (tx) => {
      await lockCheckinSession(tx, checkinSessionId);
      const cs = await tx.checkinSession.findUnique({
        where: { id: checkinSessionId },
        include: { session: { include: { classSection: true } } },
      });

      if (!cs) {
        throw new AppError('Không tìm thấy phiên điểm danh.', 404, 'CHECKIN_SESSION_NOT_FOUND');
      }
      if (
        role === 'TEACHER' &&
        cs.session.classSection.teacherId !== teacherId &&
        cs.session.substituteTeacherId !== teacherId
      ) {
        throw new AppError('Bạn không có quyền đóng điểm danh cho lớp học phần này.', 403, 'FORBIDDEN');
      }
      if (!cs.isActive) return null;

      await tx.checkinSession.update({
        where: { id: checkinSessionId },
        data: { isActive: false, attendanceChanges: Prisma.DbNull },
      });

      if (!markAbsentForMissing) {
        await discardCheckinAttendance(tx, cs);
        return null;
      }

      const records = await tx.attendanceRecord.findMany({
        where: { sessionId: cs.sessionId },
        select: { studentId: true },
      });
      const missingStudents = await tx.enrollment.findMany({
        where: {
          classSectionId: cs.session.classSectionId,
          studentId: { notIn: records.map((record) => record.studentId) },
        },
        select: { studentId: true },
      });
      if (missingStudents.length > 0) {
        await tx.attendanceRecord.createMany({
          data: missingStudents.map(({ studentId }) => ({
            sessionId: cs.sessionId,
            studentId,
            status: AttendanceStatus.UNEXCUSED_ABSENCE,
            note: QR_ABSENCE_NOTE,
          })),
          skipDuplicates: true,
        });
      }
      await tx.attendanceSession.update({
        where: { id: cs.sessionId },
        data: { status: SessionStatus.COMPLETED },
      });
      await warningService.evaluateClassAttendance(
        cs.session.classSectionId, cs.session.sessionNumber, tx
      );
    }, ATTENDANCE_TRANSACTION);

    return { closed: true };
  }

  /**
   * Sinh viên xem danh sách phiên điểm danh đang mở của các lớp mình đăng ký
   */
  async getActiveSessionsForStudent(studentId: string) {
    const now = new Date();
    const activeSessions = await prisma.checkinSession.findMany({
      where: {
        isActive: true,
        expiresAt: { gt: now },
        session: {
          classSection: {
            enrollments: {
              some: { studentId },
            },
          },
        },
      },
      include: {
        session: {
          include: {
            classSection: {
              include: {
                course: { select: { code: true, name: true } },
                teacher: { select: { fullName: true } },
              },
            },
            records: {
              where: { studentId },
            },
          },
        },
        violations: {
          where: { studentId },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return activeSessions.map((cs) => ({
      checkinSessionId: cs.id,
      sessionId: cs.sessionId,
      sectionCode: cs.session.classSection.sectionCode,
      courseCode: cs.session.classSection.course.code,
      courseName: cs.session.classSection.course.name,
      teacherName: cs.session.classSection.teacher.fullName,
      room: cs.session.roomOverride || cs.session.classSection.room,
      sessionNumber: cs.session.sessionNumber,
      expiresAt: cs.expiresAt,
      radiusMeters: cs.radiusMeters,
      alreadyCheckedIn: cs.session.records.length > 0,
      myRecord: cs.session.records[0] || null,
      myViolations: cs.violations,
    }));
  }

  /**
   * Sinh viên gửi điểm danh (quét QR hoặc nhập OTP 6 số) + kiểm tra IP, thiết bị và GPS
   * - Nếu vi phạm: vẫn ghi nhận tạm kèm gắn cờ đỏ (isFlagged = true), tạo CheckinViolation gửi về GV
   *   VÀ trả cảnh báo vi phạm chi tiết ngay về màn hình sinh viên!
   */
  async submitStudentCheckin(studentId: string, input: ScanInput) {
    const scan = { studentId, input, receivedAt: Date.now() };
    const id = input.checkinSessionId || await locateSession('otp', scan);
    return submitScans(id, scan);
  }

  /**
   * Giảng viên xử lý cảnh báo vi phạm: Chấp nhận (bỏ cờ) hoặc Hủy (đánh vắng không phép)
   */
  async resolveViolation(violationId: string, action: 'APPROVED' | 'REJECTED') {
    const violation = await prisma.checkinViolation.findUnique({
      where: { id: violationId },
      include: {
        checkinSession: { include: { session: true } },
      },
    });

    if (!violation) {
      throw new AppError('Không tìm thấy bản ghi vi phạm.', 404, 'VIOLATION_NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      const session = await lockCheckinSession(tx, violation.checkinSessionId);
      // Xử lý tất cả các vi phạm của cùng SV trong phiên này
      const updatedViolations = await tx.checkinViolation.updateMany({
        where: {
          checkinSessionId: violation.checkinSessionId,
          studentId: violation.studentId,
        },
        data: {
          isResolved: true,
          resolutionAction: action,
        },
      });
      if (!session || updatedViolations.count === 0) {
        throw new AppError('Không tìm thấy bản ghi vi phạm.', 404, 'VIOLATION_NOT_FOUND');
      }

      const change = getAttendanceChanges(session.attendanceChanges).records[violation.studentId];
      await tx.attendanceRecord.updateMany({
        where: {
          sessionId: violation.sessionId,
          studentId: violation.studentId,
          markedAt: change ? new Date(change.submittedAt) : undefined,
        },
        data: action === 'APPROVED'
          ? { isFlagged: false, note: APPROVED_NOTE }
          : { status: AttendanceStatus.UNEXCUSED_ABSENCE, isFlagged: false, note: REJECTED_NOTE },
      });
      if (!session.isActive && action === 'REJECTED') {
        await warningService.evaluateClassAttendance(
          violation.checkinSession.session.classSectionId,
          violation.checkinSession.session.sessionNumber, tx, [violation.studentId]
        );
      }
    }, ATTENDANCE_TRANSACTION);

    return { resolved: true, action };
  }
}
