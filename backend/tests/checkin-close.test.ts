import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckinService, generateRotatingOtp } from '../src/services/checkin.service';

const { prisma, tx, evaluateWarnings } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(), $executeRaw: vi.fn(),
    checkinSession: { findUnique: vi.fn(), update: vi.fn() },
    attendanceRecord: {
      findUnique: vi.fn(), findMany: vi.fn(),
      updateMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn(),
    },
    attendanceSession: { update: vi.fn() },
    enrollment: { findMany: vi.fn() },
    checkinViolation: { deleteMany: vi.fn(), createManyAndReturn: vi.fn() },
  };
  return {
    tx,
    prisma: { $transaction: vi.fn(), checkinSession: { findMany: vi.fn() } },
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
    tx.$queryRaw.mockResolvedValue([active]);
    tx.enrollment.findMany.mockResolvedValue([{ studentId: 'first', student: { studentCode: 'SV1', fullName: 'A' } }]);
    tx.attendanceRecord.findMany.mockResolvedValue([{
      ...previous, id: 'previous-record', studentId: 'first', markedAt: previousMarkedAt,
    }]);
    tx.$executeRaw.mockResolvedValue(1);

    await service.submitStudentCheckin('first', {
      checkinSessionId: 'qr', otp, lat: 10.87, lng: 106.80, ipAddress: '127.0.0.1',
    });

    expect(tx.checkinSession.update).toHaveBeenCalledWith({
      where: { id: 'qr' }, select: { id: true },
      data: { attendanceChanges: { records: {
        first: { submittedAt: expect.any(String), previous },
      } } },
    });
    const updates = JSON.parse(tx.$executeRaw.mock.calls[0][1]);
    expect(updates).toMatchObject([{ id: 'previous-record', previousTime: previousMarkedAt.toISOString() }]);
  });

  it('từ chối yêu cầu quét đang gửi khi phiên vừa đóng', async () => {
    const now = Date.now();
    const { otp } = generateRotatingOtp(checkin.secretSeed, checkin.rotationSeconds, now);
    tx.$queryRaw.mockResolvedValue([{ isActive: false }]);

    await expect(service.submitStudentCheckin('first', {
      checkinSessionId: 'qr', otp, ipAddress: '127.0.0.1',
    })).rejects.toMatchObject({ code: 'CHECKIN_EXPIRED' });

    expect(tx.attendanceRecord.updateMany).not.toHaveBeenCalled();
    expect(tx.attendanceRecord.createMany).not.toHaveBeenCalled();
  });
  function ready(count: number) {
    const { otp } = generateRotatingOtp(checkin.secretSeed, checkin.rotationSeconds);
    tx.$queryRaw.mockResolvedValue([{
      ...checkin, checkIpEnabled: true, createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
      centerLat: 10, centerLng: 106, radiusMeters: 50, attendanceChanges: { records: {} },
    }]);
    tx.enrollment.findMany.mockResolvedValue(Array.from({ length: count }, (_, i) => ({
      studentId: String(i), student: { studentCode: 'SV' + i, fullName: 'Name' + i },
    })));
    tx.attendanceRecord.findMany.mockResolvedValue([]);
    tx.attendanceRecord.createMany.mockImplementation(({ data }) => ({ count: data.length }));
    tx.checkinViolation.createManyAndReturn.mockImplementation(({ data }) => data);
    return (i: number, overrides = {}) => service.submitStudentCheckin(String(i), {
      checkinSessionId: 'qr', otp, lat: 10, lng: 106, deviceHash: 'd' + i, ipAddress: 'ip' + i, ...overrides,
    });
  }

  it('ghi 100 sinh viên trong một giao dịch, một lần cập nhật nhật ký', async () => {
    const scan = ready(100);
    const responses = await Promise.all(Array.from({ length: 100 }, (_, i) => scan(i)));
    expect(responses.every(r => r.checkedIn && !r.isFlagged)).toBe(true);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.attendanceRecord.createMany).toHaveBeenCalledTimes(1);
    expect(tx.attendanceRecord.createMany.mock.calls[0][0].data).toHaveLength(100);
    expect(tx.checkinSession.update).toHaveBeenCalledTimes(1);
    expect(Object.keys(tx.checkinSession.update.mock.calls[0][0].data.attendanceChanges.records)).toHaveLength(100);
  });

  it('tách lỗi từng người và phát hiện IP, thiết bị trùng ngay trong lô', async () => {
    const scan = ready(3);
    const results = await Promise.allSettled([
      scan(0), scan(0), scan(1, { otp: 'xxxxxx' }), scan(99),
      scan(2, { ipAddress: 'ip0', deviceHash: 'd0', lat: 1 }), scan(1),
    ]);
    expect(results).toMatchObject([
      { status: 'fulfilled', value: { isFlagged: false } },
      { status: 'rejected', reason: { code: 'ALREADY_CHECKED_IN' } },
      { status: 'rejected', reason: { code: 'OTP_EXPIRED_OR_INVALID' } },
      { status: 'rejected', reason: { code: 'NOT_ENROLLED' } },
      { status: 'fulfilled', value: { isFlagged: true, violations: [
        { violationType: 'GPS_OUT_OF_RANGE' }, { violationType: 'DUPLICATE_DEVICE' }, { violationType: 'DUPLICATE_IP' },
      ] } },
      { status: 'fulfilled', value: { isFlagged: false } },
    ]);
    expect(tx.attendanceRecord.createMany.mock.calls[0][0].data).toHaveLength(3);
  });

  it('không trả thành công nếu giao dịch không commit', async () => {
    const scan = ready(2);
    prisma.$transaction.mockImplementationOnce(async callback => {
      await callback(tx);
      throw new Error('rollback');
    });
    const results = await Promise.allSettled([scan(0), scan(1)]);
    expect(results.map(r => r.status)).toEqual(['rejected', 'rejected']);
    await expect(scan(0)).resolves.toMatchObject({ checkedIn: true });
  });

  it('tìm phiên từ OTP không kèm mã phiên và kiểm tra lại sau khi khóa', async () => {
    const scan = ready(1);
    prisma.checkinSession.findMany.mockResolvedValue([{ ...checkin, session: {
      classSection: { enrollments: [{ studentId: '0' }] },
    } }]);
    await expect(scan(0, { checkinSessionId: undefined })).resolves.toMatchObject({ checkinSessionId: 'qr' });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
