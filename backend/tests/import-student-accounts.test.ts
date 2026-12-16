import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import * as xlsx from 'xlsx';
import { ImportService } from '../src/services/import.service';

import { importStudents, loadSections, newStats } from '../src/services/import-batch';

const prisma = vi.hoisted(() => ({
  $executeRaw: vi.fn(),
  classSection: { findMany: vi.fn() },
  student: { findMany: vi.fn(), createMany: vi.fn() },
  user: { findMany: vi.fn(), createMany: vi.fn() },
  enrollment: { findMany: vi.fn(), createMany: vi.fn() },
}));
vi.mock('../src/lib/prisma', () => ({ prisma }));

function workbook(email = ''): Buffer {
  const book = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet([['MaNhomLop']]), 'Lop');
  xlsx.utils.book_append_sheet(book, xlsx.utils.json_to_sheet([
    { MaSV: 'SV01', HoTenSV: 'An', EmailSV: email, MaMonDangKy: 'IT01' },
  ]), 'SinhVien');
  return xlsx.write(book, { type: 'buffer', bookType: 'xlsx' });
}

describe('Tài khoản sinh viên khi import Excel', () => {
  const service = new ImportService();
  const profile = {
    id: 'student', studentCode: 'SV01', fullName: 'An', email: 'an@school.edu.vn', userId: null,
  };

  async function executeImport(file: Buffer) {
    const { students } = service.parseAndValidateWorkbook(file);
    const stats = newStats();
    await importStudents(prisma as any, students, await bcrypt.hash(stats.defaultPasswords.student, 4),
      await loadSections('semester'), stats);
    return { stats };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$executeRaw.mockResolvedValue(1);
    prisma.classSection.findMany.mockResolvedValue([{
      id: 'section', sectionCode: 'IT01.A', course: { code: 'IT01' },
      _count: { enrollments: 0 }, maxStudents: 50,
    }]);
    prisma.student.findMany.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.enrollment.createMany.mockResolvedValue({ count: 1 });
  });

  it('tạo hồ sơ và tài khoản cùng lúc, dùng mã SV khi thiếu email', async () => {
    const { stats } = await executeImport(workbook());
    const [account] = prisma.user.createMany.mock.calls[0][0].data;
    expect(account).toMatchObject({ role: 'STUDENT', email: 'sv01@school.edu.vn', fullName: 'An' });
    expect(prisma.student.createMany.mock.calls[0][0].data[0]).toMatchObject({
      studentCode: 'SV01', email: account.email, userId: account.id,
    });
    expect(await bcrypt.compare(stats.defaultPasswords.student, account.passwordHash)).toBe(true);
    expect(stats.createdStudentAccounts).toBe(1);
    expect(stats.createdEnrollments).toBe(1);
  });

  it('bổ sung tài khoản theo email hồ sơ cũ và không tạo lại khi import lần hai', async () => {
    prisma.student.findMany
      .mockResolvedValueOnce([profile])
      .mockResolvedValueOnce([{ ...profile, userId: 'linked' }]);
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: profile.id, classSectionId: 'section' }]);
    const file = workbook();
    const first = await executeImport(file);
    const second = await executeImport(file);
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    const [account] = prisma.user.createMany.mock.calls[0][0].data;
    expect(account).toMatchObject({ email: profile.email, role: 'STUDENT' });
    expect(JSON.parse(prisma.$executeRaw.mock.calls[0][2])).toEqual([{ id: profile.id, user_id: account.id }]);
    expect(prisma.student.createMany).not.toHaveBeenCalled();
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(first.stats.createdStudentAccounts).toBe(1);
    expect(second.stats.createdStudentAccounts).toBe(0);
    expect(prisma.enrollment.createMany).not.toHaveBeenCalled();
  });

  it.each([true, false])('liên kết tài khoản sẵn có, hồ sơ đã có = %s', async (existing) => {
    if (existing) prisma.student.findMany.mockResolvedValue([profile]);
    prisma.user.findMany.mockResolvedValue([{ id: 'user', role: 'STUDENT', email: profile.email }]);
    const { stats } = await executeImport(workbook('AN@school.edu.vn'));
    if (existing) {
      expect(JSON.parse(prisma.$executeRaw.mock.calls[0][2])).toEqual([{ id: profile.id, user_id: 'user' }]);
    } else {
      expect(prisma.student.createMany.mock.calls[0][0].data[0].userId).toBe('user');
    }
    expect(prisma.user.createMany).not.toHaveBeenCalled();
    expect(stats.createdStudentAccounts).toBe(0);
    expect(stats.createdEnrollments).toBe(1);
  });

  it.each([
    { role: 'TEACHER' }, { role: 'ADMIN' }, { role: 'STUDENT', studentProfile: { id: 'other' } },
  ])('bỏ qua tài khoản đã thuộc người khác (%j)', async (user) => {
    prisma.user.findMany.mockResolvedValue([{ ...user, email: profile.email }]);
    const { stats } = await executeImport(workbook(profile.email));
    expect(stats.warnings[0]).toContain('SV01');
    expect(stats.createdStudentAccounts).toBe(0);
    expect(prisma.student.createMany).not.toHaveBeenCalled();
    expect(prisma.enrollment.createMany).not.toHaveBeenCalled();
  });

  it('không ghi danh nhầm khi mã và email khớp hai hồ sơ khác nhau', async () => {
    prisma.student.findMany.mockResolvedValue([profile, { ...profile, studentCode: 'SV02', email: 'b@school.edu.vn' }]);
    const { stats } = await executeImport(workbook('b@school.edu.vn'));
    expect(stats.warnings[0]).toContain('mã sinh viên khác');
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.enrollment.createMany).not.toHaveBeenCalled();
  });

  it('báo lỗi email không thể dùng để đăng nhập ngay khi xem trước', () => {
    const result = service.parseAndValidateWorkbook(workbook('invalid'));
    expect(result.students).toHaveLength(0);
    expect(result.errors[0]).toMatchObject({ row: 2, message: 'EmailSV không hợp lệ.' });
  });

  it('không tạo tài khoản với email không hợp lệ trong hồ sơ cũ', async () => {
    prisma.student.findMany.mockResolvedValue([{ ...profile, email: 'invalid' }]);
    const { stats } = await executeImport(workbook());
    expect(stats.warnings[0]).toContain('email trong hồ sơ không hợp lệ');
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });
});
