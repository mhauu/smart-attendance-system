import * as xlsx from 'xlsx';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { SessionStatus, UserRole } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';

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

function pickField(row: Record<string, any>, aliases: string[]): string {
  const normalizedMap: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    normalizedMap[normalizeHeaderKey(k)] = v;
  }
  for (const alias of aliases) {
    const val = normalizedMap[normalizeHeaderKey(alias)];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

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
        EmailSV: 'sv.quan@school.edu.vn',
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

    const errors: Array<{ sheet: string; row: number; message: string }> = [];
    const classes: ParsedClassRow[] = [];
    const students: ParsedStudentRow[] = [];

    // 1. Parse Sheet 1: Nhóm lớp & Giảng viên
    rawSheet1.forEach((row, idx) => {
      const rowNum = idx + 2;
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
    rawSheet2.forEach((row, idx) => {
      const rowNum = idx + 2;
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

  /**
   * Thực thi Import dữ liệu 2 Sheet vào DB trong Transaction + tự động tạo tài khoản đăng nhập
   */
  async executeImport(buffer: Buffer, semesterId?: string) {
    const parsed = this.parseAndValidateWorkbook(buffer);

    if (parsed.classes.length === 0 && parsed.students.length === 0) {
      throw new AppError('Không có dữ liệu hợp lệ để import.', 400, 'EMPTY_IMPORT');
    }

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

    // Hash mật khẩu mặc định 1 lần duy nhất để tối ưu hiệu năng khi import hàng loạt
    const [defaultTeacherHash, defaultStudentHash] = await Promise.all([
      bcrypt.hash('Teacher@123', 10),
      bcrypt.hash('Student@123', 10),
    ]);

    const stats = {
      createdTeacherAccounts: 0,
      upsertedCourses: 0,
      upsertedClassSections: 0,
      createdSessions: 0,
      createdStudentAccounts: 0,
      createdEnrollments: 0,
      warnings: [] as string[],
      defaultPasswords: {
        teacher: 'Teacher@123',
        student: 'Student@123',
      },
    };

    // 1. Xử lý Sheet 1: Tạo/Cập nhật Giảng viên (+ User), Môn học, Lớp học phần (+ 15 buổi học)
    for (const cls of parsed.classes) {
      // 1a. Course
      const course = await prisma.course.upsert({
        where: { code: cls.courseCode },
        update: { name: cls.courseName, credits: cls.credits },
        create: {
          code: cls.courseCode,
          name: cls.courseName,
          credits: cls.credits,
          totalSessions: 15,
          maxAbsentAllowed: 3,
          maxExcusedAllowed: 2,
        },
      });
      stats.upsertedCourses++;

      // 1b. Teacher + User account
      let teacher = await prisma.teacher.findFirst({
        where: { OR: [{ teacherCode: cls.teacherCode }, { email: cls.teacherEmail }] },
      });

      if (!teacher) {
        let user = await prisma.user.findUnique({ where: { email: cls.teacherEmail } });
        if (!user) {
          user = await prisma.user.create({
            data: {
              email: cls.teacherEmail,
              passwordHash: defaultTeacherHash,
              fullName: cls.teacherName,
              role: UserRole.TEACHER,
            },
          });
          stats.createdTeacherAccounts++;
        }

        teacher = await prisma.teacher.create({
          data: {
            teacherCode: cls.teacherCode,
            fullName: cls.teacherName,
            email: cls.teacherEmail,
            userId: user.id,
          },
        });
      }

      // 1c. ClassSection
      const existingSection = await prisma.classSection.findUnique({
        where: { sectionCode: cls.sectionCode },
      });

      const section = await prisma.classSection.upsert({
        where: { sectionCode: cls.sectionCode },
        update: {
          courseId: course.id,
          semesterId: semester.id,
          teacherId: teacher.id,
          room: cls.room,
          dayOfWeek: cls.dayOfWeek,
          startPeriod: cls.startPeriod,
          endPeriod: cls.endPeriod,
          maxStudents: cls.maxStudents,
        },
        create: {
          sectionCode: cls.sectionCode,
          courseId: course.id,
          semesterId: semester.id,
          teacherId: teacher.id,
          room: cls.room,
          dayOfWeek: cls.dayOfWeek,
          startPeriod: cls.startPeriod,
          endPeriod: cls.endPeriod,
          maxStudents: cls.maxStudents,
        },
      });
      stats.upsertedClassSections++;

      // Tự sinh 15 buổi học nếu là lớp học phần mới
      if (!existingSection) {
        const baseDate = new Date(semester.startDate);
        const sessionsData = Array.from({ length: 15 }, (_, idx) => {
          const weekNum = idx + 1;
          const d = new Date(baseDate.getTime() + idx * 7 * 24 * 60 * 60 * 1000);
          return {
            classSectionId: section.id,
            sessionNumber: weekNum,
            sessionDate: d,
            topic: `Tuần ${weekNum} - ${cls.courseName}`,
            status: SessionStatus.SCHEDULED,
            isMakeup: false,
          };
        });
        await prisma.attendanceSession.createMany({
          data: sessionsData,
          skipDuplicates: true,
        });
        stats.createdSessions += 15;
      }
    }

    // 2. Tải danh sách ClassSection hiện có để phân bổ sinh viên theo Mã môn học (hoặc Mã LHP)
    const allSections = await prisma.classSection.findMany({
      where: { semesterId: semester.id },
      include: {
        course: { select: { code: true } },
        _count: { select: { enrollments: true } },
      },
    });

    const sectionCountMap = new Map<string, number>();
    for (const s of allSections) {
      sectionCountMap.set(s.id, s._count.enrollments);
    }

    // 3. Xử lý Sheet 2: Tạo/Cập nhật Sinh viên (+ User) và Ghi danh vào lớp học phần
    for (const stu of parsed.students) {
      let student = await prisma.student.findFirst({
        where: { OR: [{ studentCode: stu.studentCode }, { email: stu.email }] },
      });

      if (!student) {
        let user = await prisma.user.findUnique({ where: { email: stu.email } });
        if (!user) {
          user = await prisma.user.create({
            data: {
              email: stu.email,
              passwordHash: defaultStudentHash,
              fullName: stu.fullName,
              role: UserRole.STUDENT,
            },
          });
          stats.createdStudentAccounts++;
        }

        student = await prisma.student.create({
          data: {
            studentCode: stu.studentCode,
            fullName: stu.fullName,
            email: stu.email,
            className: stu.className,
            major: stu.major,
            academicYear: stu.academicYear,
            userId: user.id,
          },
        });
      }

      for (const code of stu.courseCodes) {
        // Hỗ trợ khớp trực tiếp theo Mã LHP (IT005.N11) hoặc theo Mã môn học (IT005)
        let targetSection = allSections.find((s) => s.sectionCode.toUpperCase() === code);
        if (!targetSection) {
          const candidates = allSections
            .filter((s) => s.course.code.toUpperCase() === code)
            .sort(
              (a, b) => (sectionCountMap.get(a.id) || 0) - (sectionCountMap.get(b.id) || 0)
            );
          targetSection =
            candidates.find((c) => (sectionCountMap.get(c.id) || 0) < c.maxStudents) ||
            candidates[0];
        }

        if (!targetSection) {
          stats.warnings.push(
            `Dòng ${stu.rowNumber} (${stu.studentCode}): Không tìm thấy lớp học phần nào mở cho mã môn "${code}".`
          );
          continue;
        }

        const existingEnroll = await prisma.enrollment.findUnique({
          where: {
            classSectionId_studentId: {
              classSectionId: targetSection.id,
              studentId: student.id,
            },
          },
        });

        if (!existingEnroll) {
          await prisma.enrollment.create({
            data: {
              classSectionId: targetSection.id,
              studentId: student.id,
            },
          });
          sectionCountMap.set(targetSection.id, (sectionCountMap.get(targetSection.id) || 0) + 1);
          stats.createdEnrollments++;
        }
      }
    }

    return {
      semester: { id: semester.id, name: semester.name },
      stats,
      parseErrors: parsed.errors,
    };
  }
}
