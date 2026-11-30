import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ScheduleChangeStatus, ScheduleChangeType } from '@prisma/client';
import { ScheduleChangeService } from '../services/scheduleChange.service';
import { sendCreated, sendSuccess, sendBadRequest } from '../utils/response';

const scheduleChangeService = new ScheduleChangeService();

const createScheduleChangeSchema = z.object({
  classSectionId: z.string().min(1, 'Vui lòng chọn lớp học phần'),
  sessionId: z.string().min(1, 'Vui lòng chọn buổi học'),
  changeType: z.nativeEnum(ScheduleChangeType),
  reason: z.string().min(5, 'Vui lòng nhập lý do ít nhất 5 ký tự').max(500),
  proposedDate: z.string().optional(),
  proposedRoom: z.string().max(50).optional(),
  proposedStartPeriod: z.coerce.number().int().min(1).max(12).optional(),
  proposedEndPeriod: z.coerce.number().int().min(1).max(12).optional(),
  substituteTeacherId: z.string().optional(),
});

const reviewScheduleChangeSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  adminNote: z.string().max(300).optional(),
});

export class ScheduleChangeController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const teacherId = req.user?.teacherId;
      if (!teacherId) {
        return sendBadRequest(res, 'Chỉ giảng viên mới có thể tạo đơn thay đổi lịch dạy.');
      }
      const parsed = createScheduleChangeSchema.parse(req.body);
      const created = await scheduleChangeService.createRequest(teacherId, parsed);
      sendCreated(res, created, 'Đã gửi đơn thay đổi lịch dạy đến Phòng Đào tạo chờ duyệt.');
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const status = req.query.status as ScheduleChangeStatus | undefined;
      const list = await scheduleChangeService.listRequests({
        role: req.user!.role,
        teacherId: req.user?.teacherId,
        studentId: req.user?.studentId,
        status,
      });
      sendSuccess(res, list, 'Lấy danh sách đơn thay đổi lịch dạy thành công');
    } catch (error) {
      next(error);
    }
  }

  async review(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = reviewScheduleChangeSchema.parse(req.body);
      const updated = await scheduleChangeService.reviewRequest(
        req.params.id,
        req.user!.id,
        parsed
      );
      sendSuccess(
        res,
        updated,
        parsed.status === 'APPROVED'
          ? 'Đã duyệt đơn thay đổi lịch dạy và cập nhật lịch học.'
          : 'Đã từ chối đơn thay đổi lịch dạy.'
      );
    } catch (error) {
      next(error);
    }
  }
}
