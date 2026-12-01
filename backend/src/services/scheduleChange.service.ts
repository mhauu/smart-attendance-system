import { prisma } from '../lib/prisma';
import { ScheduleChangeStatus, ScheduleChangeType, SessionStatus } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';

export class ScheduleChangeService {
  async createRequest(
    teacherId: string,
    input: {
      classSectionId: string;
      sessionId: string;
      changeType: ScheduleChangeType;
      reason: string;
      proposedDate?: string;
      proposedRoom?: string;
      proposedStartPeriod?: number;
      proposedEndPeriod?: number;
      substituteTeacherId?: string;
    }
  ) {
    const session = await prisma.attendanceSession.findUnique({
      where: { id: input.sessionId },
      include: { classSection: true },
    });

    if (!session || session.classSectionId !== input.classSectionId) {
      throw new AppError('Không tìm thấy buổi học tương ứng với lớp học phần.', 404, 'SESSION_NOT_FOUND');
    }

    if (session.classSection.teacherId !== teacherId) {
      throw new AppError('Bạn chỉ có thể tạo đơn thay đổi lịch cho lớp học phần mình phụ trách.', 403, 'FORBIDDEN');
    }

    if (session.status === SessionStatus.CANCELLED) {
      throw new AppError('Buổi học này đã bị hủy/đổi lịch trước đó.', 400, 'SESSION_ALREADY_CANCELLED');
    }

    if (input.changeType === ScheduleChangeType.RESCHEDULE && !input.proposedDate) {
      throw new AppError('Vui lòng chọn ngày dạy bù khi đổi lịch dạy.', 400, 'MISSING_PROPOSED_DATE');
    }

    if (input.changeType === ScheduleChangeType.SUBSTITUTE) {
      if (!input.substituteTeacherId) {
        throw new AppError('Vui lòng chọn giảng viên dạy thay.', 400, 'MISSING_SUBSTITUTE_TEACHER');
      }
      if (input.substituteTeacherId === teacherId) {
        throw new AppError('Giảng viên dạy thay phải khác giảng viên hiện tại.', 400, 'INVALID_SUBSTITUTE');
      }
      const sub = await prisma.teacher.findUnique({ where: { id: input.substituteTeacherId } });
      if (!sub) {
        throw new AppError('Không tìm thấy giảng viên dạy thay.', 404, 'TEACHER_NOT_FOUND');
      }
    }

    const pendingExists = await prisma.scheduleChangeRequest.findFirst({
      where: {
        sessionId: input.sessionId,
        status: ScheduleChangeStatus.PENDING,
      },
    });
    if (pendingExists) {
      throw new AppError('Buổi học này đang có một đơn thay đổi lịch chờ Phòng Đào tạo duyệt.', 409, 'PENDING_EXISTS');
    }

    return prisma.scheduleChangeRequest.create({
      data: {
        classSectionId: input.classSectionId,
        sessionId: input.sessionId,
        requestedByTeacherId: teacherId,
        changeType: input.changeType,
        reason: input.reason.trim(),
        proposedDate: input.proposedDate ? new Date(input.proposedDate) : null,
        proposedRoom: input.proposedRoom?.trim() || null,
        proposedStartPeriod: input.proposedStartPeriod || null,
        proposedEndPeriod: input.proposedEndPeriod || null,
        substituteTeacherId: input.substituteTeacherId || null,
      },
      include: {
        classSection: {
          select: {
            id: true,
            sectionCode: true,
            room: true,
            course: { select: { code: true, name: true } },
          },
        },
        session: {
          select: { id: true, sessionNumber: true, sessionDate: true, topic: true, status: true },
        },
        requestedByTeacher: {
          select: { id: true, teacherCode: true, fullName: true },
        },
        substituteTeacher: {
          select: { id: true, teacherCode: true, fullName: true },
        },
      },
    });
  }

  async listRequests(filters: {
    role: string;
    teacherId?: string;
    studentId?: string;
    status?: ScheduleChangeStatus;
  }) {
    const where: any = {};
    if (filters.status) where.status = filters.status;

    if (filters.role === 'TEACHER') {
      where.OR = [
        { requestedByTeacherId: filters.teacherId },
        { substituteTeacherId: filters.teacherId },
      ];
    } else if (filters.role === 'STUDENT') {
      where.status = ScheduleChangeStatus.APPROVED;
      where.classSection = {
        enrollments: {
          some: { studentId: filters.studentId },
        },
      };
    }

    return prisma.scheduleChangeRequest.findMany({
      where,
      include: {
        classSection: {
          select: {
            id: true,
            sectionCode: true,
            room: true,
            dayOfWeek: true,
            startPeriod: true,
            endPeriod: true,
            course: { select: { code: true, name: true } },
          },
        },
        session: {
          select: { id: true, sessionNumber: true, sessionDate: true, topic: true, status: true },
        },
        requestedByTeacher: {
          select: { id: true, teacherCode: true, fullName: true },
        },
        substituteTeacher: {
          select: { id: true, teacherCode: true, fullName: true },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async reviewRequest(
    requestId: string,
    adminUserId: string,
    input: { status: 'APPROVED' | 'REJECTED'; adminNote?: string }
  ) {
    const request = await prisma.scheduleChangeRequest.findUnique({
      where: { id: requestId },
      include: {
        session: true,
        classSection: true,
      },
    });

    if (!request) {
      throw new AppError('Không tìm thấy đơn thay đổi lịch dạy.', 404, 'NOT_FOUND');
    }

    if (request.status !== ScheduleChangeStatus.PENDING) {
      throw new AppError('Đơn thay đổi lịch dạy này đã được xử lý trước đó.', 400, 'ALREADY_REVIEWED');
    }

    return prisma.$transaction(async (tx) => {
      const updatedReq = await tx.scheduleChangeRequest.update({
        where: { id: requestId },
        data: {
          status:
            input.status === 'APPROVED'
              ? ScheduleChangeStatus.APPROVED
              : ScheduleChangeStatus.REJECTED,
          adminNote: input.adminNote?.trim() || null,
          reviewedById: adminUserId,
          reviewedAt: new Date(),
        },
        include: {
          classSection: {
            select: {
              id: true,
              sectionCode: true,
              room: true,
              course: { select: { code: true, name: true } },
            },
          },
          session: {
            select: { id: true, sessionNumber: true, sessionDate: true, topic: true, status: true },
          },
          requestedByTeacher: { select: { id: true, teacherCode: true, fullName: true } },
          substituteTeacher: { select: { id: true, teacherCode: true, fullName: true } },
        },
      });

      if (input.status === 'APPROVED') {
        if (request.changeType === ScheduleChangeType.RESCHEDULE && request.proposedDate) {
          // 1. Đánh dấu buổi gốc là CANCELLED (Nghỉ do đổi lịch)
          await tx.attendanceSession.update({
            where: { id: request.sessionId },
            data: {
              status: SessionStatus.CANCELLED,
              topic: `${request.session.topic || `Buổi ${request.session.sessionNumber}`} [Nghỉ - Đã chuyển lịch dạy bù]`,
            },
          });

          // 2. Tạo buổi dạy bù tương ứng cho cùng tuần học để giữ nguyên ma trận 15 tuần
          await tx.attendanceSession.upsert({
            where: {
              classSectionId_sessionNumber_isMakeup: {
                classSectionId: request.classSectionId,
                sessionNumber: request.session.sessionNumber,
                isMakeup: true,
              },
            },
            update: {
              sessionDate: request.proposedDate,
              status: SessionStatus.SCHEDULED,
              makeupForSessionId: request.sessionId,
              roomOverride: request.proposedRoom || request.classSection.room,
              startPeriodOverride: request.proposedStartPeriod || request.classSection.startPeriod,
              endPeriodOverride: request.proposedEndPeriod || request.classSection.endPeriod,
              topic: `[Dạy bù Tuần ${request.session.sessionNumber}] ${request.session.topic || ''}`.trim(),
            },
            create: {
              classSectionId: request.classSectionId,
              sessionNumber: request.session.sessionNumber,
              sessionDate: request.proposedDate,
              status: SessionStatus.SCHEDULED,
              isMakeup: true,
              makeupForSessionId: request.sessionId,
              roomOverride: request.proposedRoom || request.classSection.room,
              startPeriodOverride: request.proposedStartPeriod || request.classSection.startPeriod,
              endPeriodOverride: request.proposedEndPeriod || request.classSection.endPeriod,
              topic: `[Dạy bù Tuần ${request.session.sessionNumber}] ${request.session.topic || ''}`.trim(),
            },
          });
        } else if (
          request.changeType === ScheduleChangeType.SUBSTITUTE &&
          request.substituteTeacherId
        ) {
          // Gán giảng viên dạy thay cho buổi học
          await tx.attendanceSession.update({
            where: { id: request.sessionId },
            data: {
              substituteTeacherId: request.substituteTeacherId,
            },
          });
        }
      }

      return updatedReq;
    });
  }
}
