import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { AttendanceStatus, SessionStatus, ViolationType } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';
import { WarningService } from './warning.service';

const warningService = new WarningService();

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
      data: { isActive: false },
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

  /**
   * Đóng phiên điểm danh & đánh dấu vắng không phép cho các SV chưa điểm danh (tùy chọn)
   */
  async closeCheckinSession(checkinSessionId: string, markAbsentForMissing = false) {
    const cs = await prisma.checkinSession.findUnique({
      where: { id: checkinSessionId },
      include: {
        session: {
          include: {
            classSection: { include: { enrollments: true } },
            records: true,
          },
        },
      },
    });

    if (!cs) {
      throw new AppError('Không tìm thấy phiên điểm danh.', 404, 'CHECKIN_SESSION_NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.checkinSession.update({
        where: { id: checkinSessionId },
        data: { isActive: false },
      });

      if (markAbsentForMissing) {
        const recordedIds = new Set(cs.session.records.map((r) => r.studentId));
        const missingStudents = cs.session.classSection.enrollments.filter(
          (e) => !recordedIds.has(e.studentId)
        );
        for (const enr of missingStudents) {
          await tx.attendanceRecord.create({
            data: {
              sessionId: cs.sessionId,
              studentId: enr.studentId,
              status: AttendanceStatus.UNEXCUSED_ABSENCE,
              note: 'Không điểm danh trong phiên QR/OTP',
            },
          });
        }
      }

      await tx.attendanceSession.update({
        where: { id: cs.sessionId },
        data: { status: SessionStatus.COMPLETED },
      });
    });

    await warningService.evaluateClassAttendance(
      cs.session.classSectionId,
      cs.session.sessionNumber
    );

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
  async submitStudentCheckin(
    studentId: string,
    input: {
      checkinSessionId?: string;
      otp: string;
      lat?: number | null;
      lng?: number | null;
      deviceHash?: string;
      ipAddress: string;
    }
  ) {
    const now = new Date();

    // Tìm phiên điểm danh (theo checkinSessionId nếu quét QR/chọn lớp, hoặc tìm theo OTP trong các lớp SV học)
    let cs = null;
    if (input.checkinSessionId) {
      cs = await prisma.checkinSession.findUnique({
        where: { id: input.checkinSessionId },
        include: {
          session: {
            include: {
              classSection: {
                include: {
                  course: true,
                  enrollments: { where: { studentId } },
                },
              },
            },
          },
        },
      });
    } else {
      const candidates = await prisma.checkinSession.findMany({
        where: {
          isActive: true,
          expiresAt: { gt: now },
          session: {
            classSection: {
              enrollments: { some: { studentId } },
            },
          },
        },
        include: {
          session: {
            include: {
              classSection: {
                include: {
                  course: true,
                  enrollments: { where: { studentId } },
                },
              },
            },
          },
        },
      });
      cs = candidates.find((item) =>
        verifyRotatingOtp(item.secretSeed, item.rotationSeconds, input.otp, now.getTime())
      );
    }

    if (!cs) {
      throw new AppError(
        'Mã OTP/QR không hợp lệ hoặc không có phiên điểm danh nào đang mở cho lớp của bạn.',
        400,
        'INVALID_CHECKIN_CODE'
      );
    }

    if (!cs.isActive || now.getTime() > cs.expiresAt.getTime()) {
      throw new AppError('Phiên điểm danh đã đóng hoặc đã hết thời gian.', 400, 'CHECKIN_EXPIRED');
    }

    if (cs.session.classSection.enrollments.length === 0) {
      throw new AppError('Bạn không thuộc danh sách sinh viên của lớp học phần này.', 403, 'NOT_ENROLLED');
    }

    // Xác thực mã OTP động
    const isOtpValid = verifyRotatingOtp(cs.secretSeed, cs.rotationSeconds, input.otp, now.getTime());
    if (!isOtpValid) {
      throw new AppError(
        'Mã QR / OTP đã hết hạn hoặc không chính xác. Vui lòng quét/nhập mã mới nhất trên màn chiếu.',
        400,
        'OTP_EXPIRED_OR_INVALID'
      );
    }

    // Kiểm tra xem sinh viên đã điểm danh buổi này chưa
    const existingRecord = await prisma.attendanceRecord.findUnique({
      where: {
        sessionId_studentId: {
          sessionId: cs.sessionId,
          studentId,
        },
      },
    });
    if (existingRecord && (existingRecord.status === 'PRESENT' || existingRecord.status === 'LATE')) {
      throw new AppError('Bạn đã điểm danh thành công cho buổi học này rồi.', 409, 'ALREADY_CHECKED_IN');
    }

    // Xác định trạng thái CÓ MẶT hay ĐI TRỄ
    const elapsedMinutes = (now.getTime() - cs.createdAt.getTime()) / (60 * 1000);
    const status =
      elapsedMinutes > cs.lateAfterMinutes ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;

    // ─── KIỂM TRA VI PHẠM GPS, THIẾT BỊ VÀ IP ───
    const violationsToCreate: Array<{
      violationType: ViolationType;
      details: string;
      distanceMeters?: number;
    }> = [];

    let distanceMeters: number | undefined;
    if (typeof input.lat === 'number' && typeof input.lng === 'number') {
      distanceMeters = calculateDistanceMeters(cs.centerLat, cs.centerLng, input.lat, input.lng);
      if (distanceMeters > cs.radiusMeters) {
        violationsToCreate.push({
          violationType: ViolationType.GPS_OUT_OF_RANGE,
          distanceMeters,
          details: `Vị trí GPS cách lớp học ${distanceMeters}m (vượt quá bán kính cho phép ${cs.radiusMeters}m).`,
        });
      }
    } else {
      violationsToCreate.push({
        violationType: ViolationType.GPS_OUT_OF_RANGE,
        details: 'Không thu thập được tọa độ GPS từ thiết bị khi điểm danh.',
      });
    }

    // Kiểm tra các bản ghi điểm danh khác trong cùng buổi học
    const otherRecords = await prisma.attendanceRecord.findMany({
      where: {
        sessionId: cs.sessionId,
        studentId: { not: studentId },
      },
      include: {
        student: { select: { studentCode: true, fullName: true } },
      },
    });

    if (input.deviceHash) {
      const sameDevice = otherRecords.find((r) => r.deviceHash && r.deviceHash === input.deviceHash);
      if (sameDevice) {
        violationsToCreate.push({
          violationType: ViolationType.DUPLICATE_DEVICE,
          details: `Phát hiện điểm danh hộ: Trùng thiết bị với tài khoản ${sameDevice.student.studentCode} (${sameDevice.student.fullName}).`,
        });
      }
    }

    if (cs.checkIpEnabled && input.ipAddress) {
      const sameIp = otherRecords.find((r) => r.checkinIp && r.checkinIp === input.ipAddress);
      if (sameIp) {
        violationsToCreate.push({
          violationType: ViolationType.DUPLICATE_IP,
          details: `Cảnh báo trùng địa chỉ IP (${input.ipAddress}) với tài khoản ${sameIp.student.studentCode} (${sameIp.student.fullName}).`,
        });
      }
    }

    const isFlagged = violationsToCreate.length > 0;
    const violationNote = isFlagged
      ? `[CỜ VI PHẠM] ${violationsToCreate.map((v) => v.details).join(' | ')}`
      : 'Điểm danh QR/OTP hợp lệ';

    // Ghi nhận tạm vào AttendanceRecord + lưu bảng CheckinViolation
    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.attendanceRecord.upsert({
        where: {
          sessionId_studentId: {
            sessionId: cs!.sessionId,
            studentId,
          },
        },
        update: {
          status,
          note: violationNote,
          isFlagged,
          checkinIp: input.ipAddress,
          checkinLat: input.lat ?? null,
          checkinLng: input.lng ?? null,
          deviceHash: input.deviceHash || null,
          markedAt: now,
        },
        create: {
          sessionId: cs!.sessionId,
          studentId,
          status,
          note: violationNote,
          isFlagged,
          checkinIp: input.ipAddress,
          checkinLat: input.lat ?? null,
          checkinLng: input.lng ?? null,
          deviceHash: input.deviceHash || null,
          markedAt: now,
        },
      });

      const createdViolations = [];
      for (const v of violationsToCreate) {
        const cv = await tx.checkinViolation.create({
          data: {
            checkinSessionId: cs!.id,
            sessionId: cs!.sessionId,
            studentId,
            violationType: v.violationType,
            details: v.details,
            ipAddress: input.ipAddress,
            deviceHash: input.deviceHash || null,
            lat: input.lat ?? null,
            lng: input.lng ?? null,
            distanceMeters: v.distanceMeters ?? null,
          },
        });
        createdViolations.push(cv);
      }

      return { record, createdViolations };
    });

    return {
      checkedIn: true,
      status,
      isFlagged,
      distanceMeters: distanceMeters ?? null,
      sectionCode: cs.session.classSection.sectionCode,
      courseName: cs.session.classSection.course.name,
      sessionNumber: cs.session.sessionNumber,
      violations: result.createdViolations,
      studentAlert: isFlagged
        ? `CẢNH BÁO VI PHẠM ĐIỂM DANH: Hệ thống đã ghi nhận tạm nhưng gắn cờ vi phạm và gửi thông báo về giảng viên (${violationsToCreate
            .map((v) => v.details)
            .join(' ')})`
        : null,
    };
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
      // Xử lý tất cả các vi phạm của cùng SV trong phiên này
      await tx.checkinViolation.updateMany({
        where: {
          checkinSessionId: violation.checkinSessionId,
          studentId: violation.studentId,
        },
        data: {
          isResolved: true,
          resolutionAction: action,
        },
      });

      if (action === 'APPROVED') {
        await tx.attendanceRecord.updateMany({
          where: {
            sessionId: violation.sessionId,
            studentId: violation.studentId,
          },
          data: {
            isFlagged: false,
            note: 'Giảng viên đã xác nhận hợp lệ sau cảnh báo vi phạm',
          },
        });
      } else {
        await tx.attendanceRecord.updateMany({
          where: {
            sessionId: violation.sessionId,
            studentId: violation.studentId,
          },
          data: {
            status: AttendanceStatus.UNEXCUSED_ABSENCE,
            isFlagged: false,
            note: 'Hủy điểm danh do vi phạm IP/GPS',
          },
        });
      }
    });

    if (action === 'REJECTED') {
      await warningService.evaluateClassAttendance(
        violation.checkinSession.session.classSectionId,
        violation.checkinSession.session.sessionNumber
      );
    }

    return { resolved: true, action };
  }
}
