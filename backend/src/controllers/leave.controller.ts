import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { LeaveRequestStatus } from '@prisma/client';
import { LeaveService } from '../services/leave.service';
import { sendCreated, sendSuccess, sendBadRequest } from '../utils/response';

const leaveService = new LeaveService();

const createLeaveSchema = z.object({
  classSectionId: z.string().min(1, 'Vui lòng chọn lớp học phần'),
  sessionId: z.string().min(1, 'Vui lòng chọn buổi học'),
  reason: z.string().min(5, 'Lý do xin nghỉ cần ít nhất 5 ký tự').max(500),
});

const reviewLeaveSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  teacherNote: z.string().max(300).optional(),
});

export class LeaveController {
  async getQuota(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = req.user?.studentId;
      if (!studentId) {
        return sendBadRequest(res, 'Tài khoản này không có hồ sơ sinh viên.');
      }
      const quota = await leaveService.getStudentLeaveQuota(studentId, req.params.classSectionId);
      sendSuccess(res, quota, 'Lấy hạn mức nghỉ có phép thành công');
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = req.user?.studentId;
      if (!studentId) {
        return sendBadRequest(res, 'Chỉ tài khoản sinh viên mới có thể nộp đơn xin nghỉ học.');
      }
      const parsed = createLeaveSchema.parse(req.body);
      const proofImageUrl = req.file ? `/uploads/leave-proofs/${req.file.filename}` : null;

      const created = await leaveService.createLeaveRequest(studentId, {
        ...parsed,
        proofImageUrl,
      });

      sendCreated(res, created, 'Đã gửi đơn xin nghỉ học đến giảng viên phụ trách.');
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const status = req.query.status as LeaveRequestStatus | undefined;
      const classSectionId = req.query.classSectionId as string | undefined;

      const requests = await leaveService.getLeaveRequests({
        role: req.user!.role,
        studentId: req.user?.studentId,
        teacherId: req.user?.teacherId,
        status,
        classSectionId,
      });

      sendSuccess(res, requests, 'Lấy danh sách đơn xin nghỉ học thành công');
    } catch (error) {
      next(error);
    }
  }

  async review(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = reviewLeaveSchema.parse(req.body);
      const updated = await leaveService.reviewLeaveRequest(
        req.params.id,
        req.user!.id,
        req.user!.role,
        req.user?.teacherId,
        parsed
      );

      sendSuccess(
        res,
        updated,
        parsed.status === 'APPROVED'
          ? 'Đã duyệt đơn nghỉ có phép và cập nhật bảng điểm danh.'
          : 'Đã từ chối đơn xin nghỉ học.'
      );
    } catch (error) {
      next(error);
    }
  }
}
