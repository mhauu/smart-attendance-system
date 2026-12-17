import { AttendanceRecord, CheckinSession, Prisma } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';

export type ScanSession = Pick<CheckinSession,
  'id' | 'sessionId' | 'isActive' | 'expiresAt' | 'createdAt' | 'attendanceChanges' |
  'secretSeed' | 'rotationSeconds' | 'lateAfterMinutes' | 'centerLat' | 'centerLng' |
  'radiusMeters' | 'checkIpEnabled'
> & { classSectionId: string; sessionNumber: number; sectionCode: string; courseName: string };

// Dùng cùng khóa với thao tác đóng phiên. Chỉ khóa hàng QR, không khóa lớp/môn học.
export async function lockScanSession(tx: Prisma.TransactionClient, id: string) {
  const [session] = await tx.$queryRaw<ScanSession[]>`
    SELECT q.id, q.session_id AS "sessionId", q.is_active AS "isActive",
      q.expires_at AS "expiresAt", q.created_at AS "createdAt",
      q.attendance_changes AS "attendanceChanges", q.secret_seed AS "secretSeed",
      q.rotation_seconds AS "rotationSeconds", q.late_after_minutes AS "lateAfterMinutes",
      q.center_lat AS "centerLat", q.center_lng AS "centerLng",
      q.radius_meters AS "radiusMeters", q.check_ip_enabled AS "checkIpEnabled",
      s.class_section_id AS "classSectionId", s.session_number AS "sessionNumber",
      c.section_code AS "sectionCode", m.name AS "courseName"
    FROM checkin_sessions q
    JOIN attendance_sessions s ON s.id = q.session_id
    JOIN class_sections c ON c.id = s.class_section_id
    JOIN courses m ON m.id = c.course_id
    WHERE q.id = ${id} FOR UPDATE OF q
  `;
  return session;
}

export type ScanRecord = Omit<AttendanceRecord, 'id'>;
export type ScanUpdate = ScanRecord & { id: string; previousTime: Date };

export async function writeScans(tx: Prisma.TransactionClient, inserts: ScanRecord[], updates: ScanUpdate[]) {
  let saved = 0;
  if (inserts.length) {
    saved += (await tx.attendanceRecord.createMany({ data: inserts, skipDuplicates: true })).count;
  }
  if (updates.length) {
    // Không ghi đè nếu giảng viên sửa điểm danh hoặc duyệt nghỉ trong lúc quét.
    saved += await tx.$executeRaw`
      UPDATE attendance_records a SET status = r.status::"AttendanceStatus",
        note = r.note, is_flagged = r."isFlagged", checkin_ip = r."checkinIp",
        checkin_lat = r."checkinLat", checkin_lng = r."checkinLng",
        device_hash = r."deviceHash", marked_at = r."markedAt"
      FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS r(
        id text, status text, note text, "isFlagged" boolean, "checkinIp" text,
        "checkinLat" float8, "checkinLng" float8, "deviceHash" text,
        "markedAt" timestamp, "previousTime" timestamp
      )
      WHERE a.id = r.id AND a.marked_at = r."previousTime"
    `;
  }
  if (saved !== inserts.length + updates.length) {
    throw new AppError('Kết quả điểm danh vừa được cập nhật. Vui lòng thử lại.', 409, 'ATTENDANCE_CHANGED');
  }
}
