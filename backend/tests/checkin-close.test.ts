import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckinService, generateRotatingOtp } from '../src/services/checkin.service';

const { prisma, tx, evaluateWarnings } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    checkinSession: { findUnique: vi.fn(), update: vi.fn() },
    attendanceRecord: {
      findUnique: vi.fn(), findMany: vi.fn(),
      updateMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn(),
    },
    attendanceSession: { update: vi.fn() },
    enrollment: { findMany: vi.fn() },
    checkinViolation: { deleteMany: vi.fn() },
  };
  return {
    tx,
    prisma: { $transaction: vi.fn(), checkinSession: { findUnique: vi.fn() } },
    evaluateWarnings: vi.fn(),
  };
});

vi.mock('../src/lib/prisma', () => ({ prisma }));
vi.mock('../src/services/warning.service', () => ({
  WarningService: class { evaluateClassAttendance = evaluateWarnings; },
}));

describe('Đóng phiên điểm danh QR/OTP', () => {
  const service = new CheckinService();
  const previousMarkedAt = new Date('2026-06-01T08:00:00Z');
  const submittedAt = new Date('2026-06-01T08:05:00Z');
  const previous = {
    status: 'EXCUSED_ABSENCE', note: 'Đã duyệt nghỉ phép', isFlagged: false,
    checkinIp: null, checkinLat: null, checkinLng: null, deviceHash: null,
    markedAt: previousMarkedAt.toISOString(),
  };
  const checkin = {
    id: 'qr', sessionId: 'lesson', isActive: true, secretSeed: 'test-secret',
    rotationSeconds: 45, lateAfterMinutes: 10, checkIpEnabled: false,
    createdAt: previousMarkedAt, expiresAt: new Date('2026-06-01T08:20:00Z'),
    session: {
      classSectionId: 'section', sessionNumber: 1,
      classSection: { teacherId: 'teacher', enrollments: [{ studentId: 'first' }] },
    },
    attendanceChanges: {
      records: {
        first: { submittedAt: submittedAt.toISOString(), previous: null },
        excused: { submittedAt: submittedAt.toISOString(), previous },
      },
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation((callback) => callback(tx));
    tx.$queryRaw.mockResolvedValue([checkin]);
    tx.checkinSession.findUnique.mockResolvedValue(checkin);
  });

  it('chỉ hủy lượt quét của phiên và khôi phục điểm danh trước đó', async () => {
    await service.closeCheckinSession('qr', false, 'teacher', 'TEACHER');

    expect(tx.checkinSession.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'qr' }, data: expect.objectContaining({ isActive: false }),
    }));
    expect(tx.attendanceRecord.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ sessionId: 'lesson', studentId: 'first', markedAt: submittedAt }] },
    });
    expect(tx.attendanceRecord.updateMany).toHaveBeenCalledWith({
      where: { sessionId: 'lesson', studentId: 'excused', markedAt: submittedAt },
      data: { ...previous, markedAt: previousMarkedAt },
    });
    expect(tx.checkinViolation.deleteMany).toHaveBeenCalledWith({ where: { checkinSessionId: 'qr' } });
    expect(tx.attendanceRecord.createMany).not.toHaveBeenCalled();
    expect(tx.attendanceSession.update).not.toHaveBeenCalled();
    expect(evaluateWarnings).not.toHaveBeenCalled();
  });

  it('giữ kết quả hiện có và chỉ đánh vắng sinh viên chưa có bản ghi khi chốt phiên', async () => {
    tx.attendanceRecord.findMany.mockResolvedValue([{ studentId: 'first' }, { studentId: 'excused' }]);
    tx.enrollment.findMany.mockResolvedValue([{ studentId: 'missing' }]);

    await service.closeCheckinSession('qr', true, 'teacher', 'TEACHER');

    expect(tx.enrollment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { classSectionId: 'section', studentId: { notIn: ['first', 'excused'] } },
    }));
    expect(tx.attendanceRecord.createMany).toHaveBeenCalledWith({
      data: [{
        sessionId: 'lesson', studentId: 'missing', status: 'UNEXCUSED_ABSENCE',
        note: 'Không điểm danh trong phiên QR/OTP',
      }],
      skipDuplicates: true,
    });
    expect(tx.attendanceSession.update).toHaveBeenCalledWith({
      where: { id: 'lesson' }, data: { status: 'COMPLETED' },
    });
    expect(tx.attendanceRecord.deleteMany).not.toHaveBeenCalled();
    expect(tx.checkinViolation.deleteMany).not.toHaveBeenCalled();
    expect(evaluateWarnings).toHaveBeenCalledWith('section', 1, tx);
  });

  it('giới hạn dữ liệu QR cũ cần hủy theo nguồn và thời gian của phiên', async () => {
    tx.checkinSession.findUnique.mockResolvedValue({ ...checkin, attendanceChanges: null });

    await service.closeCheckinSession('qr', false, 'teacher', 'TEACHER');

    expect(tx.attendanceRecord.deleteMany).toHaveBeenCalledWith({
      where: { OR: [expect.objectContaining({
        sessionId: 'lesson', checkinIp: { not: null },
        markedAt: { gte: checkin.createdAt, lte: checkin.expiresAt },
        OR: expect.arrayContaining([{ note: { startsWith: '[CỜ VI PHẠM] ' } }]),
      })] },
    });
  });

  it('không hủy kết quả khi gửi lại yêu cầu đóng một phiên đã chốt', async () => {
    tx.checkinSession.findUnique.mockResolvedValue({ ...checkin, isActive: false });

    await service.closeCheckinSession('qr', false, 'teacher', 'TEACHER');

    expect(tx.checkinSession.update).not.toHaveBeenCalled();
    expect(tx.attendanceRecord.deleteMany).not.toHaveBeenCalled();
  });

  it('lưu trạng thái trước khi lượt quét thay thế kết quả đã có', async () => {
    const now = Date.now();
    const { otp } = generateRotatingOtp(checkin.secretSeed, checkin.rotationSeconds, now);
    const active = {
      ...checkin,
      expiresAt: new Date(now + 60_000), centerLat: 10.87, centerLng: 106.80, radiusMeters: 100,
      attendanceChanges: { records: {} },
      session: {
        ...checkin.session,
        classSection: { ...checkin.session.classSection, course: { name: 'Course' } },
      },
    };
    prisma.checkinSession.findUnique.mockResolvedValue(active);
    tx.$queryRaw.mockResolvedValue([active]);
    tx.attendanceRecord.findUnique.mockResolvedValue({
      ...previous, id: 'previous-record', markedAt: previousMarkedAt,
    });
    tx.attendanceRecord.findMany.mockResolvedValue([]);
    tx.attendanceRecord.updateMany.mockResolvedValue({ count: 1 });

    await service.submitStudentCheckin('first', {
      checkinSessionId: 'qr', otp, lat: 10.87, lng: 106.80, ipAddress: '127.0.0.1',
    });

    expect(tx.checkinSession.update).toHaveBeenCalledWith({
      where: { id: 'qr' },
      data: { attendanceChanges: { records: {
        first: { submittedAt: expect.any(String), previous },
      } } },
    });
    expect(tx.attendanceRecord.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'previous-record', markedAt: previousMarkedAt },
    }));
  });

  it('từ chối yêu cầu quét đang gửi khi phiên vừa đóng', async () => {
    const now = Date.now();
    const { otp } = generateRotatingOtp(checkin.secretSeed, checkin.rotationSeconds, now);
    prisma.checkinSession.findUnique.mockResolvedValue({ ...checkin, expiresAt: new Date(now + 60_000) });
    tx.$queryRaw.mockResolvedValue([{ isActive: false }]);

    await expect(service.submitStudentCheckin('first', {
      checkinSessionId: 'qr', otp, ipAddress: '127.0.0.1',
    })).rejects.toMatchObject({ code: 'CHECKIN_EXPIRED' });

    expect(tx.attendanceRecord.updateMany).not.toHaveBeenCalled();
    expect(tx.attendanceRecord.createMany).not.toHaveBeenCalled();
  });
});
