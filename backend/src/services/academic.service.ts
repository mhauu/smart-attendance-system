import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

export class AcademicService {
  // Lấy danh sách Học kỳ
  async getSemesters() {
    return prisma.semester.findMany({
      orderBy: { startDate: 'desc' },
    });
  }

  // Lấy danh sách Khoa
  async getFaculties() {
    return prisma.faculty.findMany({
      include: {
        _count: {
          select: { teachers: true, courses: true },
        },
      },
    });
  }

  // Lấy danh sách Môn học
  async getCourses() {
    return prisma.course.findMany({
      include: {
        faculty: { select: { id: true, code: true, name: true } },
        _count: { select: { classSections: true } },
      },
      orderBy: { code: 'asc' },
    });
  }

  // Lấy danh sách Giảng viên
  async getTeachers() {
    return prisma.teacher.findMany({
      include: {
        faculty: { select: { id: true, code: true, name: true } },
        _count: { select: { classSections: true } },
      },
      orderBy: { teacherCode: 'asc' },
    });
  }

  // Lấy danh sách Sinh viên (kèm tìm kiếm, lọc theo lớp)
  async getStudents(query: { search?: string; className?: string; page?: number; limit?: number }) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.className) {
      where.className = query.className;
    }
    if (query.search) {
      where.OR = [
        { studentCode: { contains: query.search, mode: 'insensitive' } },
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, students] = await Promise.all([
      prisma.student.count({ where }),
      prisma.student.findMany({
        where,
        skip,
        take: limit,
        include: {
          _count: { select: { enrollments: true, earlyWarnings: { where: { isResolved: false } } } },
        },
        orderBy: { studentCode: 'asc' },
      }),
    ]);

    return {
      data: students,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Lấy danh sách Lớp học phần
  async getClassSections(filters: {
    semesterId?: string;
    teacherId?: string;
    studentId?: string;
    role?: string;
    userId?: string;
  }) {
    const where: any = {};

    if (filters.semesterId) {
      where.semesterId = filters.semesterId;
    }

    // Nếu là giảng viên, xem lớp mình dạy chính hoặc được phân công dạy thay
    if (filters.teacherId) {
      where.OR = [
        { teacherId: filters.teacherId },
        { sessions: { some: { substituteTeacherId: filters.teacherId } } },
      ];
    }

    // Nếu là sinh viên, chỉ xem lớp mình có ghi danh
    if (filters.studentId) {
      where.enrollments = {
        some: { studentId: filters.studentId },
      };
    }

    const sections = await prisma.classSection.findMany({
      where,
      include: {
        course: { select: { id: true, code: true, name: true, credits: true, totalSessions: true, maxAbsentAllowed: true } },
        semester: { select: { id: true, code: true, name: true } },
        teacher: { select: { id: true, teacherCode: true, fullName: true, title: true } },
        _count: {
          select: {
            enrollments: true,
            sessions: true,
            earlyWarnings: { where: { isResolved: false } },
          },
        },
      },
      orderBy: { sectionCode: 'asc' },
    });

    return sections;
  }

  // Chi tiết Lớp học phần (kèm danh sách sinh viên & các buổi học)
  async getClassSectionDetail(id: string) {
    const section = await prisma.classSection.findUnique({
      where: { id },
      include: {
        course: true,
        semester: true,
        teacher: true,
        enrollments: {
          include: {
            student: true,
          },
          orderBy: { student: { studentCode: 'asc' } },
        },
        sessions: {
          include: {
            substituteTeacher: { select: { id: true, teacherCode: true, fullName: true } },
          },
          orderBy: [{ sessionNumber: 'asc' }, { isMakeup: 'asc' }],
        },
        earlyWarnings: {
          where: { isResolved: false },
          include: {
            student: { select: { id: true, studentCode: true, fullName: true, className: true } },
          },
          orderBy: { weekNumber: 'desc' },
        },
      },
    });

    if (!section) {
      throw new AppError('Không tìm thấy lớp học phần.', 404, 'NOT_FOUND');
    }

    return section;
  }

  // Lấy hồ sơ học tập chi tiết của 1 sinh viên (lịch sử điểm danh tất cả các môn)
  async getStudentProfile(studentId: string) {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        enrollments: {
          include: {
            classSection: {
              include: {
                course: true,
                teacher: true,
                sessions: {
                  include: {
                    records: {
                      where: { studentId },
                    },
                  },
                  orderBy: { sessionNumber: 'asc' },
                },
              },
            },
          },
        },
        earlyWarnings: {
          where: { isResolved: false },
          include: {
            classSection: {
              include: { course: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!student) {
      throw new AppError('Không tìm thấy sinh viên.', 404, 'NOT_FOUND');
    }

    // Tính toán thống kê chuyên cần cho sinh viên
    const courseStats = student.enrollments.map((enr) => {
      const allSessions = enr.classSection.sessions;
      const completedSessions = allSessions.filter((s) => s.status === 'COMPLETED');
      let presentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;
      let unexcusedCount = 0;

      for (const s of completedSessions) {
        const rec = s.records[0];
        if (rec) {
          if (rec.status === 'PRESENT') presentCount++;
          else if (rec.status === 'LATE') lateCount++;
          else if (rec.status === 'EXCUSED_ABSENCE') excusedCount++;
          else if (rec.status === 'UNEXCUSED_ABSENCE') unexcusedCount++;
        }
      }

      const totalAttended = presentCount + lateCount;
      const attendanceRate = completedSessions.length > 0
        ? Math.round((totalAttended / completedSessions.length) * 100)
        : 100;

      return {
        classSectionId: enr.classSection.id,
        sectionCode: enr.classSection.sectionCode,
        courseName: enr.classSection.course.name,
        courseCode: enr.classSection.course.code,
        credits: enr.classSection.course.credits,
        teacherName: enr.classSection.teacher.fullName,
        enrollmentStatus: enr.status,
        completedSessions: completedSessions.length,
        totalSessions: enr.classSection.course.totalSessions,
        maxAbsentAllowed: enr.classSection.course.maxAbsentAllowed,
        presentCount,
        lateCount,
        excusedCount,
        unexcusedCount,
        attendanceRate,
        isAtRisk: unexcusedCount >= 2,
        isProhibited: enr.status === 'PROHIBITED_EXAM' || unexcusedCount >= enr.classSection.course.maxAbsentAllowed,
      };
    });

    return {
      student,
      courseStats,
    };
  }
}
