import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import * as xlsx from 'xlsx';
import { ImportService } from '../src/services/import.service';

import { importClasses, newStats } from '../src/services/import-batch';

const prisma = {
  teacher: { findMany: vi.fn(), createMany: vi.fn() },
  user: { findMany: vi.fn(), createMany: vi.fn() },
  $executeRaw: vi.fn(), $queryRaw: vi.fn(),
  attendanceSession: { createMany: vi.fn() },
};

function workbook(email = '', sections = ['IT01.A']): Buffer {
  const book = xlsx.utils.book_new();
  const rows = sections.map((MaNhomLop) => ({
    MaNhomLop, MaMon: 'IT01', MaGV: 'gv01', HoTenGV: 'Minh Anh', EmailGV: email,
  }));
  xlsx.utils.book_append_sheet(book, xlsx.utils.json_to_sheet(rows), 'Lop');
  xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet([['MaSV']]), 'SinhVien');
  return xlsx.write(book, { type: 'buffer', bookType: 'xlsx' });
}

describe('Tài khoản giảng viên khi import Excel', () => {
  const service = new ImportService();
  const profile = {
    id: 'teacher', teacherCode: 'GV01', fullName: 'Minh Anh', email: 'anh@example.com', userId: null,
  };

  async function executeImport(file: Buffer) {
    const { classes } = service.parseAndValidateWorkbook(file);
    const stats = newStats();
    await importClasses(prisma as any, classes, await bcrypt.hash(stats.defaultPasswords.teacher, 4),
      { id: 'semester', startDate: new Date() } as any, stats);
    return { stats };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.teacher.findMany.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.$executeRaw.mockResolvedValue(1);
    prisma.$queryRaw.mockImplementation((_sql, _semester, rows) => JSON.parse(rows));
    prisma.attendanceSession.createMany.mockImplementation(({ data }) => ({ count: data.length }));
  });

  it('tạo tài khoản theo mã GV và phân công lớp nếu thiếu EmailGV', async () => {
    const { stats } = await executeImport(workbook());
    const [data] = prisma.teacher.createMany.mock.calls[0][0].data;
    const [account] = prisma.user.createMany.mock.calls[0][0].data;
    expect(data).toMatchObject({ teacherCode: 'GV01', email: 'gv01@school.edu.vn', userId: account.id });
    expect(account).toMatchObject({ role: 'TEACHER', email: data.email, fullName: 'Minh Anh' });
    expect(await bcrypt.compare(stats.defaultPasswords.teacher, account.passwordHash)).toBe(true);
    expect(stats.createdTeacherAccounts).toBe(1);
    expect(JSON.parse(prisma.$queryRaw.mock.calls[0][2])[0].teacher_id).toBe(data.id);
    expect(stats.createdSessions).toBe(15);
  });

  it('chỉ bổ sung một tài khoản khi hồ sơ cũ dạy hai lớp và khi nhập lại', async () => {
    prisma.teacher.findMany.mockResolvedValueOnce([profile])
      .mockResolvedValue([{ ...profile, userId: 'linked' }]);
    const file = workbook('', ['IT01.A', 'IT01.B']);
    const first = await executeImport(file);
    const second = await executeImport(file);
    expect(prisma.teacher.createMany).not.toHaveBeenCalled();
    expect(prisma.user.createMany).toHaveBeenCalledTimes(1);
    const [account] = prisma.user.createMany.mock.calls[0][0].data;
    expect(account).toMatchObject({ email: profile.email, role: 'TEACHER' });
    expect(JSON.parse(prisma.$executeRaw.mock.calls[0][2])).toEqual([{ id: profile.id, user_id: account.id }]);
    expect(first.stats).toMatchObject({ createdTeacherAccounts: 1, upsertedClassSections: 2 });
    expect(second.stats.createdTeacherAccounts).toBe(0);
  });

  it('liên kết tài khoản giảng viên chưa có hồ sơ mà không đổi mật khẩu', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'user', role: 'TEACHER', email: profile.email }]);
    const { stats } = await executeImport(workbook('ANH@example.com'));
    expect(prisma.user.createMany).not.toHaveBeenCalled();
    expect(prisma.teacher.createMany.mock.calls[0][0].data[0]).toMatchObject({
      teacherCode: 'GV01', fullName: profile.fullName, email: profile.email, userId: 'user',
    });
    expect(stats.createdTeacherAccounts).toBe(0);
  });

  it.each([
    { role: 'ADMIN' }, { role: 'STUDENT' }, { role: 'TEACHER', teacherProfile: { id: 'other' } },
  ])('không phân công lớp khi tài khoản không phù hợp (%j)', async (user) => {
    prisma.user.findMany.mockResolvedValue([{ ...user, email: profile.email }]);
    const { stats } = await executeImport(workbook(profile.email));
    expect(stats.warnings[0]).toContain('GV01');
    expect(prisma.teacher.createMany).not.toHaveBeenCalled();
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('bỏ qua email thuộc mã giảng viên khác', async () => {
    prisma.teacher.findMany.mockResolvedValue([{ ...profile, teacherCode: 'GV02' }]);
    const { stats } = await executeImport(workbook(profile.email));
    expect(stats.warnings[0]).toContain('mã giảng viên khác');
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('phát hiện lỗi EmailGV khi xem trước', () => {
    const result = service.parseAndValidateWorkbook(workbook('invalid'));
    expect(result.classes).toHaveLength(0);
    expect(result.errors[0]).toMatchObject({ sheet: 'Lop', row: 2, message: 'EmailGV không hợp lệ.' });
  });
});
