import { prisma } from '../lib/prisma';
import { AttendanceStatus, LeaveRequestStatus } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';
import { WarningService } from './warning.service';

import { ATTENDANCE_TRANSACTION } from './attendance-rules';

const warningService = new WarningService();

export class LeaveService {
  /**
   * Kiểm tra hạn mức nghỉ có phép của sinh viên trong 1 lớp học phần
   * - Nghỉ có phép tối đa `maxExcusedAllowed` (mặc định 2 buổi) không tính vào cấm thi
   * - Ngưỡng cấm thi là `maxAbsentAllowed` (mặc định 3 buổi): nếu đã chạm ngưỡng cấm thi hoặc hết lượt có phép -> không cho nộp đơn nữa
   */
  async getStudentLeaveQuota(studentId: string, classSectionId: string) {
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        classSectionId_studentId: { classSectionId, studentId },
      },
      include: {
        classSection: {
          include: { course: true },
        },
      },
    });

    if (!enrollment) {
      throw new AppError('Sinh viên không thuộc lớp học phần này.', 404, 'NOT_ENROLLED');
    }

    const maxExcusedAllowed = enrollment.classSection.course.maxExcusedAllowed ?? 2;
    const maxAbsentAllowed = enrollment.classSection.course.maxAbsentAllowed ?? 3;

    const [approvedExcusedRecords, pendingLeaveCount, unexcusedRecords] = await Promise.all([
      prisma.attendanceRecord.count({
        where: {
          studentId,
          status: AttendanceStatus.EXCUSED_ABSENCE,
          session: { classSectionId },
        },
      }),
      prisma.leaveRequest.count({
        where: {
          studentId,
          classSectionId,
          status: LeaveRequestStatus.PENDING,
        },
      }),
      prisma.attendanceRecord.count({
        where: {
          studentId,
          status: AttendanceStatus.UNEXCUSED_ABSENCE,
          session: { classSectionId },
        },
      }),
    ]);

    const isProhibited =
      enrollment.status === 'PROHIBITED_EXAM' || unexcusedRecords >= maxAbsentAllowed;
    const remainingExcused = Math.max(0, maxExcusedAllowed - approvedExcusedRecords);
    const canSubmit = !isProhibited && approvedExcusedRecords + pendingLeaveCount < maxExcusedAllowed;

    let blockReason: string | null = null;
    if (isProhibited) {
      blockReason = `Bạn đã chạm ngưỡng cấm thi (${unexcusedRecords}/${maxAbsentAllowed} buổi vắng) nên không thể nộp thêm đơn xin nghỉ.`;
    } else if (approvedExcusedRecords >= maxExcusedAllowed) {
      blockReason = `Bạn đã sử dụng hết ${maxExcusedAllowed} buổi nghỉ có phép của môn học này.`;
    } else if (approvedExcusedRecords + pendingLeaveCount >= maxExcusedAllowed) {
      blockReason = `Bạn đang có đơn chờ duyệt chạm giới hạn tối đa ${maxExcusedAllowed} buổi nghỉ có phép.`;
    }

    return {
      classSectionId,
      courseCode: enrollment.classSection.course.code,
      courseName: enrollment.classSection.course.name,
      maxExcusedAllowed,
      maxAbsentAllowed,
      approvedExcusedCount: approvedExcusedRecords,
      pendingLeaveCount,
      unexcusedCount: unexcusedRecords,
      remainingExcused,
      isProhibited,
      canSubmit,
      blockReason,
    };
  }

  /**
   * Sinh viên tạo đơn xin nghỉ học kèm lý do & ảnh minh chứng
   */
  async createLeaveRequest(
    studentId: string,
    input: {
      classSectionId: string;
      sessionId: string;
      reason: string;
      proofImageUrl?: string | null;
    }
  ) {
    const quota = await this.getStudentLeaveQuota(studentId, input.classSectionId);
    if (!quota.canSubmit) {
      throw new AppError(
        quota.blockReason || 'Không thể nộp đơn xin nghỉ học cho môn này.',
        400,
        'LEAVE_QUOTA_EXCEEDED'
      );
    }

    const session = await prisma.attendanceSession.findUnique({
      where: { id: input.sessionId },
    });

    if (!session || session.classSectionId !== input.classSectionId) {
      throw new AppError('Buổi học không hợp lệ hoặc không thuộc lớp học phần đã chọn.', 404, 'SESSION_NOT_FOUND');
    }

    if (session.status === 'CANCELLED') {
      throw new AppError('Buổi học này đã được hủy/đổi lịch, không cần xin nghỉ.', 400, 'SESSION_CANCELLED');
    }

    const existing = await prisma.leaveRequest.findUnique({
      where: {
        studentId_sessionId: {
          studentId,
          sessionId: input.sessionId,
        },
      },
    });

    if (existing && existing.status !== LeaveRequestStatus.REJECTED) {
      throw new AppError(
        existing.status === LeaveRequestStatus.APPROVED
          ? 'Đơn xin nghỉ cho buổi học này đã được duyệt.'
          : 'Bạn đã gửi đơn xin nghỉ cho buổi học này và đang chờ giảng viên duyệt.',
        409,
        'DUPLICATE_LEAVE_REQUEST'
      );
    }

    const request = await prisma.leaveRequest.upsert({
      where: {
        studentId_sessionId: {
          studentId,
          sessionId: input.sessionId,
        },
      },
      update: {
        reason: input.reason.trim(),
        proofImageUrl: input.proofImageUrl || existing?.proofImageUrl || null,
        status: LeaveRequestStatus.PENDING,
        teacherNote: null,
        reviewedById: null,
        reviewedAt: null,
      },
      create: {
        studentId,
        classSectionId: input.classSectionId,
        sessionId: input.sessionId,
        reason: input.reason.trim(),
        proofImageUrl: input.proofImageUrl || null,
        status: LeaveRequestStatus.PENDING,
      },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true, className: true } },
        classSection: {
          select: {
            id: true,
            sectionCode: true,
            course: { select: { code: true, name: true, maxExcusedAllowed: true } },
            teacher: { select: { id: true, fullName: true } },
          },
        },
        session: {
          select: { id: true, sessionNumber: true, sessionDate: true, topic: true, isMakeup: true },
        },
      },
    });

    return request;
  }

  /**
   * Lấy danh sách đơn xin nghỉ theo quyền (STUDENT / TEACHER / ADMIN)
   */
  async getLeaveRequests(filters: {
    role: string;
    studentId?: string;
    teacherId?: string;
    status?: LeaveRequestStatus;
    classSectionId?: string;
  }) {
    const where: any = {};

    if (filters.status) where.status = filters.status;
    if (filters.classSectionId) where.classSectionId = filters.classSectionId;

    if (filters.role === 'STUDENT') {
      where.studentId = filters.studentId;
    } else if (filters.role === 'TEACHER') {
      where.OR = [
        { classSection: { teacherId: filters.teacherId } },
        { session: { substituteTeacherId: filters.teacherId } },
      ];
    }

    return prisma.leaveRequest.findMany({
      where,
      include: {
        student: {
          select: { id: true, studentCode: true, fullName: true, className: true, email: true },
        },
        classSection: {
          select: {
            id: true,
            sectionCode: true,
            room: true,
            course: { select: { code: true, name: true, maxExcusedAllowed: true, maxAbsentAllowed: true } },
            teacher: { select: { id: true, fullName: true } },
          },
        },
        session: {
          select: { id: true, sessionNumber: true, sessionDate: true, topic: true, isMakeup: true },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  }

  /**
   * Giảng viên hoặc Admin duyệt / từ chối đơn xin nghỉ học
   */
  async reviewLeaveRequest(
    requestId: string,
    reviewerUserId: string,
    reviewerRole: string,
    reviewerTeacherId: string | undefined,
    input: { status: 'APPROVED' | 'REJECTED'; teacherNote?: string }
  ) {
    const leaveRequest = await prisma.leaveRequest.findUnique({
      where: { id: requestId },
      include: {
        classSection: { include: { course: true } },
        session: true,
      },
    });

    if (!leaveRequest) {
      throw new AppError('Không tìm thấy đơn xin nghỉ học.', 404, 'NOT_FOUND');
    }

    if (reviewerRole === 'TEACHER') {
      const isMainTeacher = leaveRequest.classSection.teacherId === reviewerTeacherId;
      const isSubTeacher = leaveRequest.session.substituteTeacherId === reviewerTeacherId;
      if (!isMainTeacher && !isSubTeacher) {
        throw new AppError('Bạn không phải giảng viên phụ trách lớp học phần này.', 403, 'FORBIDDEN');
      }
    }

    if (input.status === 'APPROVED') {
      // Kiểm tra lại hạn mức nghỉ có phép trước khi duyệt
      const approvedCount = await prisma.attendanceRecord.count({
        where: {
          studentId: leaveRequest.studentId,
          status: AttendanceStatus.EXCUSED_ABSENCE,
          session: { classSectionId: leaveRequest.classSectionId },
          NOT: { sessionId: leaveRequest.sessionId },
        },
      });
      const maxExcused = leaveRequest.classSection.course.maxExcusedAllowed ?? 2;
      if (approvedCount >= maxExcused) {
        throw new AppError(
          `Sinh viên đã dùng hết ${maxExcused} buổi nghỉ có phép cho môn này, không thể duyệt thêm.`,
          400,
          'LEAVE_QUOTA_EXCEEDED'
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const reqRecord = await tx.leaveRequest.update({
        where: { id: requestId },
        data: {
          status: input.status === 'APPROVED' ? LeaveRequestStatus.APPROVED : LeaveRequestStatus.REJECTED,
          teacherNote: input.teacherNote?.trim() || null,
          reviewedById: reviewerUserId,
          reviewedAt: new Date(),
        },
        include: {
          student: { select: { id: true, studentCode: true, fullName: true, className: true } },
          classSection: {
            select: {
              id: true,
              sectionCode: true,
              course: { select: { code: true, name: true } },
            },
          },
          session: {
            select: { id: true, sessionNumber: true, sessionDate: true },
          },
        },
      });

      // Nếu duyệt -> tự động đánh dấu buổi đó là EXCUSED_ABSENCE (Nghỉ có phép)
      if (input.status === 'APPROVED') {
        await tx.attendanceRecord.upsert({
          where: {
            sessionId_studentId: {
              sessionId: leaveRequest.sessionId,
              studentId: leaveRequest.studentId,
            },
          },
          update: {
            status: AttendanceStatus.EXCUSED_ABSENCE,
            note: `[Nghỉ có phép] ${leaveRequest.reason}`,
            markedAt: new Date(),
          },
          create: {
            sessionId: leaveRequest.sessionId,
            studentId: leaveRequest.studentId,
            status: AttendanceStatus.EXCUSED_ABSENCE,
            note: `[Nghỉ có phép] ${leaveRequest.reason}`,
          },
        });
        await warningService.evaluateClassAttendance(
          leaveRequest.classSectionId, leaveRequest.session.sessionNumber, tx, [leaveRequest.studentId]
        );
      }

      return reqRecord;
    }, ATTENDANCE_TRANSACTION);

    return updated;
  }
}
