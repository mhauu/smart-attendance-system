import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { CheckinService } from '../services/checkin.service';
import { sendCreated, sendSuccess, sendBadRequest } from '../utils/response';

const checkinService = new CheckinService();

const openSessionSchema = z.object({
  sessionId: z.string().min(1),
  durationMinutes: z.coerce.number().int().min(1).max(120).optional(),
  lateAfterMinutes: z.coerce.number().int().min(1).max(120).optional(),
  rotationSeconds: z.coerce.number().int().min(15).max(300).optional(),
  centerLat: z.coerce.number().min(-90).max(90).optional(),
  centerLng: z.coerce.number().min(-180).max(180).optional(),
  radiusMeters: z.coerce.number().int().min(20).max(5000).optional(),
  checkIpEnabled: z.boolean().optional(),
});

const submitCheckinSchema = z.object({
  checkinSessionId: z.string().max(128).regex(/^[^\x00]*$/).optional(),
  otp: z.string().min(6, 'Mã OTP gồm 6 chữ số').max(6),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  deviceHash: z.string().max(128).regex(/^[^\x00]*$/).optional(),
});

const resolveViolationSchema = z.object({
  action: z.enum(['APPROVED', 'REJECTED']),
});

const closeSessionSchema = z.object({
  markAbsentForMissing: z.boolean().default(false),
});

function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  let ip =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim()) ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
  if (ip.startsWith('::ffff:')) {
    ip = ip.substring(7);
  }
  return ip;
}

export class CheckinController {
  async openSession(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = openSessionSchema.parse(req.body);
      const state = await checkinService.openCheckinSession(
        req.user?.teacherId || '',
        req.user!.role,
        parsed
      );
      sendCreated(res, state, 'Đã mở phiên điểm danh QR/OTP thành công.');
    } catch (error) {
      next(error);
    }
  }

  async getLiveState(req: Request, res: Response, next: NextFunction) {
    try {
      const state = await checkinService.getLiveCheckinState(req.params.checkinSessionId);
      sendSuccess(res, state, 'Lấy trạng thái phiên điểm danh thành công');
    } catch (error) {
      next(error);
    }
  }

  async closeSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { markAbsentForMissing } = closeSessionSchema.parse(req.body ?? {});
      const data = await checkinService.closeCheckinSession(
        req.params.checkinSessionId,
        markAbsentForMissing,
        req.user?.teacherId || '',
        req.user!.role
      );
      sendSuccess(res, data, 'Đã đóng phiên điểm danh.');
    } catch (error) {
      next(error);
    }
  }

  async getStudentActive(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = req.user?.studentId;
      if (!studentId) {
        return sendBadRequest(res, 'Tài khoản này không có hồ sơ sinh viên.');
      }
      const list = await checkinService.getActiveSessionsForStudent(studentId);
      sendSuccess(res, list, 'Lấy danh sách phiên điểm danh đang mở thành công');
    } catch (error) {
      next(error);
    }
  }

  async submitStudentCheckin(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = req.user?.studentId;
      if (!studentId) {
        return sendBadRequest(res, 'Chỉ sinh viên mới có thể thực hiện điểm danh.');
      }
      const parsed = submitCheckinSchema.parse(req.body);
      const ipAddress = extractClientIp(req);

      const data = await checkinService.submitStudentCheckin(studentId, {
        ...parsed,
        ipAddress,
      });

      sendSuccess(
        res,
        data,
        data.isFlagged
          ? 'Đã ghi nhận tạm kèm CẢNH BÁO VI PHẠM!'
          : 'Điểm danh thành công!'
      );
    } catch (error) {
      next(error);
    }
  }

  async resolveViolation(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = resolveViolationSchema.parse(req.body);
      const data = await checkinService.resolveViolation(req.params.violationId, parsed.action);
      sendSuccess(
        res,
        data,
        parsed.action === 'APPROVED'
          ? 'Đã xác nhận hợp lệ và gỡ cờ vi phạm.'
          : 'Đã hủy điểm danh và chuyển sang vắng không phép.'
      );
    } catch (error) {
      next(error);
    }
  }
}
