import { AttendanceStatus, EnrollmentStatus, WarningLevel } from '@prisma/client';

export const ATTENDANCE_TRANSACTION = { maxWait: 10_000, timeout: 30_000 };
export const QR_ABSENCE_NOTE = 'Không điểm danh trong phiên QR/OTP';

type CourseLimits = { maxAbsentAllowed: number; maxExcusedAllowed: number };
type Rules = { consecutiveAbsentMax: number; midtermCheckpointWeek: number; midtermMaxAbsent: number };
type Lesson = {
  week: number;
  completed: boolean;
  records: Map<string, AttendanceStatus>;
};

// Tính một lần theo thứ tự thời gian. Buổi chính và buổi bù cùng tuần có chung một cảnh báo.
export function assessAttendance(
  studentId: string, lessons: Lesson[], course: CourseLimits, rules: Rules, fromWeek: number
) {
  const warnings = new Map<number, { level: WarningLevel; count: number; reason: string }>();
  let unexcused = 0;
  let excused = 0;
  let consecutive = 0;
  let longest = 0;
  let count = 0;
  let recordedWeek = false;

  for (let i = 0; i < lessons.length; i++) {
    const { week, completed, records } = lessons[i];
    const status = records.get(studentId);
    recordedWeek ||= completed || !!status;
    if (status === 'UNEXCUSED_ABSENCE') {
      unexcused++;
      longest = Math.max(longest, ++consecutive);
    } else {
      consecutive = 0;
      if (status === 'EXCUSED_ABSENCE') excused++;
    }
    if (lessons[i + 1]?.week === week) continue;
    const excess = Math.max(0, excused - course.maxExcusedAllowed);
    count = unexcused + excess;
    const evaluate = recordedWeek && week >= fromWeek;
    recordedWeek = false;
    if (!evaluate) continue;

    const detail = `${unexcused} không phép${excess ? `, ${excess} có phép vượt hạn mức` : ''}`;
    if (count >= course.maxAbsentAllowed) {
      warnings.set(week, { level: 'RED', count,
        reason: `Cấm thi do vắng ${count} buổi (${detail}) tính đến tuần ${week}.` });
    } else if (longest >= rules.consecutiveAbsentMax) {
      warnings.set(week, { level: 'DROP_RISK', count,
        reason: `Nguy cơ bỏ học do nghỉ liên tiếp ${longest} buổi tính đến tuần ${week}.` });
    } else if (count >= rules.midtermMaxAbsent && week <= rules.midtermCheckpointWeek) {
      warnings.set(week, { level: 'ORANGE', count,
        reason: `Cảnh báo sớm tuần ${week}. Đã vắng ${count} buổi (${detail}), ngưỡng cấm thi là ${course.maxAbsentAllowed} buổi.` });
    } else if (count === 1) {
      warnings.set(week, { level: 'YELLOW', count,
        reason: `Nhắc nhở tuần ${week}. Đã vắng 1 buổi (${detail}).` });
    }
  }
  return { warnings, count };
}

// Chỉ bỏ phần ghi chú do hệ thống thêm. Dữ liệu mẫu cũ có cảnh báo đỏ nhưng thiếu ghi chú.
export function examStatusChange(
  enrollment: { status: EnrollmentStatus; notes: string | null },
  count: number, limit: number, hadRedWarning: boolean
) {
  const { status, notes } = enrollment;
  if (status === 'DROPPED') return;
  const marker = /(?:^|\n)Cấm thi do vắng \d+ buổi$/;
  const automatic = status === 'PROHIBITED_EXAM' &&
    (marker.test(notes ?? '') || (!notes && hadRedWarning));
  if (status === 'PROHIBITED_EXAM' && !automatic) return;
  const original = automatic ? notes?.replace(marker, '') || null : notes;
  if (count >= limit) {
    const next = `${original ? original + '\n' : ''}Cấm thi do vắng ${count} buổi`;
    if (status !== 'PROHIBITED_EXAM' || next !== notes) {
      return { status: EnrollmentStatus.PROHIBITED_EXAM, notes: next };
    }
  } else if (automatic) {
    return { status: EnrollmentStatus.STUDYING, notes: original };
  }
}
