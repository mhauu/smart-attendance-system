import * as xlsx from 'xlsx';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { importClasses, importStudents, loadSections, newStats } from './import-batch';
import { AppError } from '../middleware/errorHandler';
import { loginSchema } from '../validators/auth.validator';

export interface ParsedClassRow {
  rowNumber: number;
  sectionCode: string;
  courseCode: string;
  courseName: string;
  credits: number;
  teacherCode: string;
  teacherName: string;
  teacherEmail: string;
  room: string;
  dayOfWeek: number;
  startPeriod: number;
  endPeriod: number;
  maxStudents: number;
}

export interface ParsedStudentRow {
  rowNumber: number;
  studentCode: string;
  fullName: string;
  email: string;
  className: string;
  major: string;
  academicYear: string;
  courseCodes: string[];
}

function normalizeHeaderKey(key: string): string {
  return key
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeRow(row: Record<string, unknown>) {
  const normalizedMap: Record<string, any> = Object.create(null);
  for (const [k, v] of Object.entries(row)) {
    normalizedMap[normalizeHeaderKey(k)] = v;
  }
  return normalizedMap;
}

function pickField(normalizedMap: Record<string, unknown>, aliases: string[]): string {
  for (const alias of aliases) {
    const val = normalizedMap[normalizeHeaderKey(alias)];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export const CLASS_BATCH = 100;
export const STUDENT_BATCH = 1000;
export type Preview = ReturnType<ImportService['parseRows']>;
export type ImportStats = ReturnType<typeof newStats>;
export type BatchSource = {
  classes: AsyncIterable<ParsedClassRow[]>;
  students: AsyncIterable<ParsedStudentRow[]>;
};

export class ImportService {
  /**
   * Tạo file Excel mẫu 2 Sheet chuẩn để Admin tải về sử dụng
   */
  generateTemplateWorkbook(): Buffer {
    const sheet1Data = [
      {
        MaNhomLop: 'IT005.N11',
        MaMon: 'IT005',
        TenMon: 'Trí tuệ nhân tạo ứng dụng',
        SoTinChi: 3,
        MaGV: 'GV005',
        HoTenGV: 'TS. Đặng Minh Tuấn',
        EmailGV: 'gv.tuan@school.edu.vn',
        Phong: 'B2.04',
        Thu: 3,
        TietBatDau: 1,
        TietKetThuc: 3,
        SiSoToiDa: 50,
      },
      {
        MaNhomLop: 'IT006.N12',
        MaMon: 'IT006',
        TenMon: 'Phát triển Ứng dụng Web nâng cao',
        SoTinChi: 3,
        MaGV: 'GV006',
        HoTenGV: 'ThS. Võ Thị Hạnh',
        EmailGV: 'gv.hanh@school.edu.vn',
        Phong: 'A1.302',
        Thu: 5,
        TietBatDau: 4,
        TietKetThuc: 6,
        SiSoToiDa: 45,
      },
    ];

    const sheet2Data = [
      {
        MaSV: 'SV220001',
        HoTenSV: 'Nguyễn Minh Quân',
        EmailSV: 'sv220001@school.edu.vn',
        LopSH: '22DTH01',
        ChuyenNganh: 'Kỹ thuật phần mềm',
        NienKhoa: '2022-2026',
        MaMonDangKy: 'IT005, IT006',
      },
      {
        MaSV: 'SV220002',
        HoTenSV: 'Trần Ngọc Lan',
        EmailSV: 'sv.lan@school.edu.vn',
        LopSH: '22DTH01',
        ChuyenNganh: 'Khoa học dữ liệu',
        NienKhoa: '2022-2026',
        MaMonDangKy: 'IT005',
      },
    ];

    const wb = xlsx.utils.book_new();
    const ws1 = xlsx.utils.json_to_sheet(sheet1Data);
    const ws2 = xlsx.utils.json_to_sheet(sheet2Data);
    xlsx.utils.book_append_sheet(wb, ws1, 'NhomLop_GiangVien');
    xlsx.utils.book_append_sheet(wb, ws2, 'SinhVien_DangKyMon');

    return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  /**
   * Phân tích và kiểm tra lỗi file Excel 2 Sheet (không ghi DB)
   */
  parseAndValidateWorkbook(buffer: Buffer) {
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    if (workbook.SheetNames.length < 2) {
      throw new AppError(
        'File Excel bắt buộc phải có ít nhất 2 Sheet (Sheet 1: Nhóm lớp & Giảng viên, Sheet 2: Sinh viên & Mã môn đăng ký).',
        400,
        'INVALID_SHEET_COUNT'
      );
    }

    const sheet1Name = workbook.SheetNames[0];
    const sheet2Name = workbook.SheetNames[1];
    const rawSheet1 = xlsx.utils.sheet_to_json<Record<string, any>>(workbook.Sheets[sheet1Name], {
      defval: '',
    });
    const rawSheet2 = xlsx.utils.sheet_to_json<Record<string, any>>(workbook.Sheets[sheet2Name], {
      defval: '',
    });

    return this.parseRows(sheet1Name, sheet2Name, rawSheet1, rawSheet2);
  }

  parseRows(sheet1Name: string, sheet2Name: string, rawSheet1: Record<string, unknown>[], rawSheet2: Record<string, unknown>[]) {
    const errors: Array<{ sheet: string; row: number; message: string }> = [];
    const classes: ParsedClassRow[] = [];
    const students: ParsedStudentRow[] = [];

    // 1. Parse Sheet 1: Nhóm lớp & Giảng viên
    rawSheet1.forEach((raw, idx) => {
      const rowNum = typeof raw.__rowNum__ === 'number' ? raw.__rowNum__ + 1 : idx + 2;
      const row = normalizeRow(raw);
      const sectionCode = pickField(row, ['MaNhomLop', 'MaLHP', 'SectionCode', 'NhomLop']);
      const courseCode = pickField(row, ['MaMon', 'MaMonHoc', 'CourseCode']);
      const courseName = pickField(row, ['TenMon', 'TenMonHoc', 'CourseName']) || `Môn ${courseCode}`;
      const teacherCode = pickField(row, ['MaGV', 'MaGiangVien', 'TeacherCode']);
      const teacherName = pickField(row, ['HoTenGV', 'TenGV', 'GiangVien', 'TeacherName']);
      const teacherEmail =
        pickField(row, ['EmailGV', 'EmailGiangVien', 'TeacherEmail']) ||
        (teacherCode ? `${teacherCode.toLowerCase()}@school.edu.vn` : '');

      if (!sectionCode || !courseCode || !teacherCode || !teacherName) {
        errors.push({
          sheet: sheet1Name,
          row: rowNum,
          message: 'Thiếu thông tin bắt buộc (MaNhomLop, MaMon, MaGV hoặc HoTenGV).',
        });
        return;
      }

      if (!loginSchema.shape.email.safeParse(teacherEmail).success) {
        errors.push({ sheet: sheet1Name, row: rowNum, message: 'EmailGV không hợp lệ.' });
        return;
      }

      const credits = Number(pickField(row, ['SoTinChi', 'Credits'])) || 3;
      const room = pickField(row, ['Phong', 'PhongHoc', 'Room']) || 'B1.01';
      const dayOfWeek = Number(pickField(row, ['Thu', 'DayOfWeek'])) || 2;
      const startPeriod = Number(pickField(row, ['TietBatDau', 'StartPeriod'])) || 1;
      const endPeriod = Number(pickField(row, ['TietKetThuc', 'EndPeriod'])) || 3;
      const maxStudents = Number(pickField(row, ['SiSoToiDa', 'MaxStudents'])) || 50;

      classes.push({
        rowNumber: rowNum,
        sectionCode: sectionCode.toUpperCase(),
        courseCode: courseCode.toUpperCase(),
        courseName,
        credits,
        teacherCode: teacherCode.toUpperCase(),
        teacherName,
        teacherEmail: teacherEmail.toLowerCase(),
        room,
        dayOfWeek: Math.min(8, Math.max(2, dayOfWeek)),
        startPeriod,
        endPeriod,
        maxStudents,
      });
    });

    // 2. Parse Sheet 2: Sinh viên & Mã môn đăng ký
    rawSheet2.forEach((raw, idx) => {
      const rowNum = typeof raw.__rowNum__ === 'number' ? raw.__rowNum__ + 1 : idx + 2;
      const row = normalizeRow(raw);
      const studentCode = pickField(row, ['MaSV', 'MaSinhVien', 'StudentCode']);
      const fullName = pickField(row, ['HoTenSV', 'HoVaTen', 'TenSV', 'FullName']);
      const email =
        pickField(row, ['EmailSV', 'Email', 'StudentEmail']) ||
        (studentCode ? `${studentCode.toLowerCase()}@school.edu.vn` : '');
      const className = pickField(row, ['LopSH', 'LopSinhHoat', 'ClassName']) || '22DTH01';
      const major = pickField(row, ['ChuyenNganh', 'Major']) || 'Công nghệ thông tin';
      const academicYear = pickField(row, ['NienKhoa', 'AcademicYear']) || '2022-2026';
      const rawCourses = pickField(row, [
        'MaMonDangKy',
        'MaMon',
        'MaMonHoc',
        'Courses',
        'CourseCodes',
      ]);

      if (!studentCode || !fullName) {
        errors.push({
          sheet: sheet2Name,
          row: rowNum,
          message: 'Thiếu MaSV hoặc HoTenSV.',
        });
        return;
      }

      if (!loginSchema.shape.email.safeParse(email).success) {
        errors.push({ sheet: sheet2Name, row: rowNum, message: 'EmailSV không hợp lệ.' });
        return;
      }

      const courseCodes = rawCourses
        ? rawCourses
            .split(/[,;|]+/)
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean)
        : [];

      if (courseCodes.length === 0) {
        errors.push({
          sheet: sheet2Name,
          row: rowNum,
          message: `Sinh viên ${studentCode} chưa có mã môn đăng ký.`,
        });
        return;
      }

      students.push({
        rowNumber: rowNum,
        studentCode: studentCode.toUpperCase(),
        fullName,
        email: email.toLowerCase(),
        className,
        major,
        academicYear,
        courseCodes,
      });
    });

    return {
      sheet1Name,
      sheet2Name,
      classes,
      students,
      errors,
      summary: {
        totalClassRows: rawSheet1.length,
        validClasses: classes.length,
        totalStudentRows: rawSheet2.length,
        validStudents: students.length,
        errorCount: errors.length,
      },
    };
  }

  async importBatches(
    source: BatchSource,
    semesterId: string | undefined,
    onCommit: (phase: 'classes' | 'students', count: number, stats: ImportStats) => void,
    cancelled: () => boolean
  ) {
    // Tìm học kỳ đích (hoặc tạo học kỳ mặc định nếu chưa có)
    let semester = semesterId
      ? await prisma.semester.findUnique({ where: { id: semesterId } })
      : await prisma.semester.findFirst({ where: { isCurrent: true } });

    if (!semester) {
      semester = await prisma.semester.findFirst({ orderBy: { startDate: 'desc' } });
    }
    if (!semester) {
      const start = new Date();
      const end = new Date(start.getTime() + 15 * 7 * 24 * 60 * 60 * 1000);
      semester = await prisma.semester.create({
        data: {
          code: `${start.getFullYear()}_1`,
          name: `Học kỳ 1 (${start.getFullYear()} - ${start.getFullYear() + 1})`,
          academicYear: `${start.getFullYear()}-${start.getFullYear() + 1}`,
          startDate: start,
          endDate: end,
          isCurrent: true,
        },
      });
    }

    const stats = newStats();
    const [teacherHash, studentHash] = await Promise.all([
      bcrypt.hash(stats.defaultPasswords.teacher, 10),
      bcrypt.hash(stats.defaultPasswords.student, 10),
    ]);

    // Chỉ công bố thống kê khi giao dịch của lô đã hoàn tất.
    const options = { maxWait: 10000, timeout: 60000 };
    for await (const rows of source.classes) {
      if (cancelled()) break;
      await prisma.$transaction(tx => importClasses(tx, rows, teacherHash, semester, stats), options);
      onCommit('classes', rows.length, { ...stats, warnings: [...stats.warnings] });
    }

    let sections: Awaited<ReturnType<typeof loadSections>> | undefined;
    for await (const rows of source.students) {
      if (cancelled()) break;
      const current = sections ??= await loadSections(semester.id);
      await prisma.$transaction(tx => importStudents(tx, rows, studentHash, current, stats), options);
      onCommit('students', rows.length, { ...stats, warnings: [...stats.warnings] });
    }
    return { semester: { id: semester.id, name: semester.name }, stats };
  }
}
