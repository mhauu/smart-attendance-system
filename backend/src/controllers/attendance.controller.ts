import { Request, Response, NextFunction } from 'express';
import { AttendanceService } from '../services/attendance.service';
import { sendSuccess } from '../utils/response';

const attendanceService = new AttendanceService();

export class AttendanceController {
  // Lấy dữ liệu điểm danh theo buổi học (Tuần k)
  async getSessionAttendance(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await attendanceService.getSessionAttendance(req.params.sessionId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  // Điểm danh đồng loạt cả lớp
  async saveBatchAttendance(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const { records } = req.body;
      const result = await attendanceService.saveBatchAttendance(sessionId, records);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }

  // Cập nhật điểm danh 1 sinh viên
  async updateSingleAttendance(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const { studentId, status, note } = req.body;
      const result = await attendanceService.updateSingleAttendance(sessionId, studentId, status, note);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
}
