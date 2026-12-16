import { randomUUID } from 'crypto';
import { writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as xlsx from 'xlsx';
import { cancelImport, currentImport, executeImport, prepareImport } from '../src/services/import-jobs';
import { STUDENT_BATCH } from '../src/services/import.service';

const prisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
  semester: { findFirst: vi.fn() },
  classSection: { findMany: vi.fn() },
  user: { findMany: vi.fn(), createMany: vi.fn() },
  student: { findMany: vi.fn(), createMany: vi.fn() },
  enrollment: { findMany: vi.fn(), createMany: vi.fn() },
}));
vi.mock('../src/lib/prisma', () => ({ prisma }));

function upload(count: number, legacy = false) {
  const path = join(tmpdir(), randomUUID());
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([['MaGV']]), 'Lop');
  const rows = Array.from({ length: count }, (_, i) => ({
    MaSV: 'SV' + i, HoTenSV: 'Nguyễn Ánh ' + i, MaMonDangKy: i === 0 ? '' : 'IT1, IT1',
  }));
  xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(rows), 'SinhVien');
  const bookType = legacy ? 'xls' : 'xlsx';
  const data = xlsx.write(wb, { type: 'buffer', bookType, compression: true, bookSST: true });
  writeFileSync(path, data);
  return { path, originalname: 'test.' + bookType, size: data.length } as Express.Multer.File;
}

const waitFor = (condition: () => boolean) => vi.waitFor(() => expect(condition()).toBe(true), { timeout: 10000 });

describe('Hàng đợi import', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.semester.findFirst.mockResolvedValue({ id: 'semester', name: 'HK1' });
    prisma.classSection.findMany.mockResolvedValue([{
      id: 'class', sectionCode: 'IT1.A', course: { code: 'IT1' }, _count: { enrollments: 0 }, maxStudents: 50,
    }]);
    prisma.$transaction.mockImplementation(task => task(prisma));
    prisma.user.findMany.mockResolvedValue([]);
    prisma.student.findMany.mockResolvedValue([]);
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.enrollment.createMany.mockImplementation(({ data }) => ({ count: data.length }));
  });

  it('đọc file một lần, giới hạn bản xem trước và chỉ tăng tiến độ khi lô đã lưu', async () => {
    const job = prepareImport('admin', upload(STUDENT_BATCH + 10));
    expect(currentImport('other')).toBeNull();
    expect(() => executeImport('other', job.id)).toThrow();
    await waitFor(() => job.status === 'ready');
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(job.preview?.students).toHaveLength(20);
    expect(job.preview?.students[0].fullName).toBe('Nguyễn Ánh 1');
    expect(job.preview?.errors[0].row).toBe(2);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    prisma.$transaction.mockImplementationOnce(async task => {
      const result = await task(prisma);
      await gate;
      return result;
    });
    executeImport('admin', job.id);
    expect(() => executeImport('admin', job.id)).toThrow();
    await waitFor(() => prisma.enrollment.createMany.mock.calls.length === 1);
    expect(currentImport('admin')).toMatchObject({ processed: 1, batches: 0 });
    release();
    await waitFor(() => job.status === 'completed');
    expect(job).toMatchObject({
      total: STUDENT_BATCH + 10, processed: STUDENT_BATCH + 10, batches: 2,
      stats: { createdStudentAccounts: STUDENT_BATCH + 9, createdEnrollments: STUDENT_BATCH + 9 },
    });
    expect(prisma.student.findMany).toHaveBeenCalledTimes(2);
    expect(prisma.user.createMany).toHaveBeenCalledTimes(2);
    expect(prisma.enrollment.createMany).toHaveBeenCalledTimes(2);
  }, 20000);

  it('dừng sau lô đang chạy, không xử lý lô tiếp theo', async () => {
    const job = prepareImport('admin', upload(STUDENT_BATCH + 10));
    await waitFor(() => job.status === 'ready');
    prisma.$transaction.mockImplementationOnce(async task => {
      cancelImport('admin', job.id);
      return task(prisma);
    });
    executeImport('admin', job.id);
    await waitFor(() => job.status === 'cancelled');
    expect(job).toMatchObject({ processed: STUDENT_BATCH, batches: 1 });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  }, 20000);

  it('không tính lô bị rollback và vẫn chạy được tác vụ mới sau lỗi', async () => {
    const job = prepareImport('admin', upload(STUDENT_BATCH + 10));
    await waitFor(() => job.status === 'ready');
    prisma.$transaction.mockImplementationOnce(task => task(prisma))
      .mockImplementationOnce(async task => {
        await task(prisma);
        throw new Error('rollback');
      });
    executeImport('admin', job.id);
    await waitFor(() => job.status === 'failed');
    expect(job).toMatchObject({ processed: STUDENT_BATCH, batches: 1,
      stats: { createdEnrollments: STUDENT_BATCH - 1 } });
    const retry = prepareImport('admin', upload(3, true));
    await waitFor(() => retry.status === 'ready');
    executeImport('admin', retry.id);
    await waitFor(() => retry.status === 'completed');
    expect(retry.processed).toBe(3);
  }, 30000);
});
