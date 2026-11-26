import { prisma } from '../lib/prisma';
import { AttendanceStatus, SessionStatus } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';
import { WarningService } from './warning.service';

const warningService = new WarningService();

export class AttendanceService {
  // Lấy dữ liệu điểm danh của một buổi học (Tuần k)
  async getSessionAttendance(sessionId: string) {
    const session = await prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: {
        classSection: {
          include: {
            course: true,
            teacher: true,
            enrollments: {
              include: {
                student: true,
              },
              orderBy: { student: { studentCode: 'asc' } },
            },
          },
        },
        records: true,
      },
    });

    if (!session) {
      throw new AppError('Không tìm thấy buổi học.', 404, 'NOT_FOUND');
    }

    // Ghép danh sách sinh viên ghi danh với bản ghi điểm danh hiện có
    const studentRecords = session.classSection.enrollments.map((enr) => {
      const record = session.records.find((r) => r.studentId === enr.studentId);
      return {
        student: enr.student,
        enrollmentStatus: enr.status,
        status: record ? record.status : AttendanceStatus.PRESENT, // Mặc định có mặt
        note: record ? record.note : '',
        markedAt: record ? record.markedAt : null,
      };
    });

    return {
      session: {
        id: session.id,
        sessionNumber: session.sessionNumber,
        sessionDate: session.sessionDate,
        topic: session.topic,
        status: session.status,
        classSection: {
          id: session.classSection.id,
          sectionCode: session.classSection.sectionCode,
          courseName: session.classSection.course.name,
          courseCode: session.classSection.course.code,
          room: session.classSection.room,
          teacherName: session.classSection.teacher.fullName,
        },
      },
      students: studentRecords,
    };
  }

  // Điểm danh đồng loạt cho cả lớp trong 1 buổi học
  async saveBatchAttendance(
    sessionId: string,
    records: Array<{
      studentId: string;
      status: AttendanceStatus;
      note?: string;
    }>
  ) {
    const session = await prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: { classSection: true },
    });

    if (!session) {
      throw new AppError('Không tìm thấy buổi học.', 404, 'NOT_FOUND');
    }

    // Thực hiện lưu/cập nhật bản ghi điểm danh trong Database Transaction
    await prisma.$transaction(async (tx) => {
      for (const item of records) {
        await tx.attendanceRecord.upsert({
          where: {
            sessionId_studentId: {
              sessionId,
              studentId: item.studentId,
            },
          },
          update: {
            status: item.status,
            note: item.note || null,
            markedAt: new Date(),
          },
          create: {
            sessionId,
            studentId: item.studentId,
            status: item.status,
            note: item.note || null,
          },
        });
      }

      // Đổi trạng thái buổi học thành COMPLETED
      await tx.attendanceSession.update({
        where: { id: sessionId },
        data: { status: SessionStatus.COMPLETED },
      });
    });

    // 🚨 KÍCH HOẠT THUẬT TOÁN ĐÁNH GIÁ CẢNH BÁO SỚM HỌC VỤ NGAY LẬP TỨC!
    await warningService.evaluateClassAttendance(
      session.classSectionId,
      session.sessionNumber
    );

    return {
      success: true,
      message: `Đã lưu điểm danh thành công cho buổi học tuần ${session.sessionNumber}.`,
    };
  }

  // Cập nhật điểm danh đơn lẻ 1 sinh viên
  async updateSingleAttendance(
    sessionId: string,
    studentId: string,
    status: AttendanceStatus,
    note?: string
  ) {
    const session = await prisma.attendanceSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) throw new AppError('Không tìm thấy buổi học.', 404, 'NOT_FOUND');

    const record = await prisma.attendanceRecord.upsert({
      where: { sessionId_studentId: { sessionId, studentId } },
      update: { status, note, markedAt: new Date() },
      create: { sessionId, studentId, status, note },
    });

    // Tự động kiểm tra cảnh báo
    await warningService.evaluateClassAttendance(
      session.classSectionId,
      session.sessionNumber
    );

    return record;
  }
}
