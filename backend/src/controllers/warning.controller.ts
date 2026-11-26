import { Request, Response, NextFunction } from 'express';
import { WarningService } from '../services/warning.service';
import { sendSuccess } from '../utils/response';
import { WarningLevel } from '@prisma/client';

const warningService = new WarningService();

export class WarningController {
  async getWarnings(req: Request, res: Response, next: NextFunction) {
    try {
      const { classSectionId, warningLevel, isResolved } = req.query;
      const data = await warningService.getWarnings({
        classSectionId: classSectionId as string,
        warningLevel: warningLevel as WarningLevel,
        isResolved: isResolved !== undefined ? isResolved === 'true' : undefined,
        studentId: req.user?.role === 'STUDENT' ? req.user.studentId : undefined,
      });
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getWarningSummary(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await warningService.getWarningSummary();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async resolveWarning(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const data = await warningService.resolveWarning(id);
      sendSuccess(res, data, 'Đã cập nhật trạng thái xử lý cảnh báo thành công.');
    } catch (err) {
      next(err);
    }
  }
}
