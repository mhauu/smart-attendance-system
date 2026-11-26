import { Request, Response, NextFunction } from 'express';
import { AnalyticsService } from '../services/analytics.service';
import { sendSuccess } from '../utils/response';

const analyticsService = new AnalyticsService();

export class AnalyticsController {
  async getOverview(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getOverviewKpis();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getProblematicCourses(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getProblematicCourses();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getProblematicTeachersAndClasses(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getProblematicTeachersAndClasses();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getAttendanceTrends(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getAttendanceTrendOverWeeks();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getTimeSlotAnalysis(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getTimeSlotAnalysis();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
}
