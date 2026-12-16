import { describe, expect, it, vi } from 'vitest';
import type { AttendanceStatus, Prisma } from '@prisma/client';
import { assessAttendance, examStatusChange } from '../src/services/attendance-rules';
import { WarningService } from '../src/services/warning.service';
import { AttendanceService } from '../src/services/attendance.service';

const transaction = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/prisma', () => ({ prisma: { $transaction: transaction } }));

const course = { maxAbsentAllowed: 3, maxExcusedAllowed: 2, totalSessions: 15 };
const config = { consecutiveAbsentMax: 3, midtermCheckpointWeek: 7, midtermMaxAbsent: 2 };
const absent = 'UNEXCUSED_ABSENCE';
const excused = 'EXCUSED_ABSENCE';
const lesson = (week: number, status?: AttendanceStatus) => ({
  week, completed: !!status, records: new Map<string, AttendanceStatus>(status ? [['sv', status]] : []),
});
const assessment = (...statuses: AttendanceStatus[]) =>
  assessAttendance('sv', statuses.map((s, i) => lesson(i + 1, s)), course, config, 1);

describe('Sửa điểm danh sau khi đóng phiên', () => {
  it('tính lại đến tuần đã học cuối cùng và bỏ qua lịch trống', () => {
    const result = assessAttendance('sv', [
      lesson(1, 'PRESENT'), lesson(2, absent), lesson(3, absent), lesson(4, absent), lesson(5),
    ], course, config, 1);
    expect(result.count).toBe(3);
    expect([...result.warnings].map(([week, w]) => [week, w.level]))
      .toEqual([[2, 'YELLOW'], [3, 'ORANGE'], [4, 'RED']]);
    expect(assessment('PRESENT', absent, 'LATE', absent).warnings.get(4)?.level).toBe('ORANGE');
  });

  it('tính phần vượt hạn mức nghỉ phép và gộp các buổi cùng tuần', () => {
    const result = assessAttendance('sv', [
      lesson(1, excused), lesson(2, excused), lesson(3, excused), lesson(3, absent),
    ], course, config, 3);
    expect(result.count).toBe(2);
    expect([...result.warnings.keys()]).toEqual([3]);
    expect(assessment(excused, excused, 'PRESENT').warnings.size).toBe(0);
  });

  it('chỉ gỡ cấm thi do chuyên cần và giữ ghi chú của giảng viên', () => {
    const change = examStatusChange({ status: 'STUDYING', notes: 'Ghi chú riêng' }, 3, 3, false)!;
    expect(change.status).toBe('PROHIBITED_EXAM');
    expect(examStatusChange(change, 3, 3, true)).toBeUndefined();
    expect(examStatusChange(change, 2, 3, true)).toEqual({ status: 'STUDYING', notes: 'Ghi chú riêng' });
    expect(examStatusChange({ status: 'PROHIBITED_EXAM', notes: 'Kỷ luật' }, 0, 3, true)).toBeUndefined();
    expect(examStatusChange({ status: 'DROPPED', notes: null }, 4, 3, false)).toBeUndefined();
    expect(examStatusChange({ status: 'PROHIBITED_EXAM', notes: null }, 0, 3, true)?.status).toBe('STUDYING');
  });

  it('lưu theo lô, chỉ xử lý người thực sự thay đổi và gỡ cảnh báo tuần cũ', async () => {
    const tx = {
      attendanceSession: { findUnique: vi.fn().mockResolvedValue({
        classSectionId: 'class', sessionNumber: 1, status: 'COMPLETED',
      }) },
      enrollment: { count: vi.fn().mockResolvedValue(2) },
      $queryRaw: vi.fn().mockResolvedValueOnce([{ studentId: 'sv' }])
        .mockResolvedValueOnce([{ studentId: 'sv', id: 'enr', status: 'STUDYING', notes: null }]),
      warningRuleConfig: { findFirst: vi.fn().mockResolvedValue(config) },
      classSection: { findUniqueOrThrow: vi.fn().mockResolvedValue({
        course,
        sessions: [{ sessionNumber: 1, status: 'COMPLETED', records: [{ studentId: 'sv', status: 'PRESENT' }] }],
        earlyWarnings: [{ id: 'old', studentId: 'sv', weekNumber: 1, warningLevel: 'YELLOW', isResolved: false }],
      }) },
      $executeRaw: vi.fn(),
    };
    transaction.mockImplementationOnce(callback => callback(tx));
    const result = await new AttendanceService().saveBatchAttendance('session', [
      { studentId: 'sv', status: 'PRESENT' }, { studentId: 'other', status: absent },
    ]);
    expect(result.changedCount).toBe(1);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { maxWait: 10000, timeout: 30000 });
    const query = tx.classSection.findUniqueOrThrow.mock.calls[0][0];
    expect(query.select.sessions.select.records.where.studentId.in).toEqual(['sv']);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw.mock.calls[0][2].values).toEqual(['old']);
  });

  it('không mở lại nhắc nhở đã xử lý nếu chỉ thay ghi chú', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ studentId: 'sv', status: 'STUDYING', notes: null }]),
      warningRuleConfig: { findFirst: vi.fn().mockResolvedValue(config) },
      classSection: { findUniqueOrThrow: vi.fn().mockResolvedValue({
        course,
        sessions: [{ sessionNumber: 1, status: 'COMPLETED', records: [{ studentId: 'sv', status: absent }] }],
        earlyWarnings: [{ studentId: 'sv', weekNumber: 1, warningLevel: 'YELLOW', absentCount: 1,
          isResolved: true, reason: 'Đã gặp sinh viên' }],
      }) },
      $executeRaw: vi.fn(),
    };
    await new WarningService().evaluateClassAttendance('class', 1, tx as unknown as Prisma.TransactionClient, ['sv']);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
});
