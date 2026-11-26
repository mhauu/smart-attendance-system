import { Request, Response, NextFunction } from 'express';
import { ReportService } from '../services/report.service';

const reportService = new ReportService();

export class ReportController {
  // Xuất file Excel danh sách sinh viên cấm thi
  async exportProhibitedExcel(req: Request, res: Response, next: NextFunction) {
    try {
      const classSectionId = req.query.classSectionId as string | undefined;
      const buffer = await reportService.exportProhibitedStudentsExcel(classSectionId);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="Danh_sach_sinh_vien_cam_thi.xlsx"');
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  }

  // Xuất file CSV danh sách cấm thi (UTF-8 BOM)
  async exportProhibitedCsv(req: Request, res: Response, next: NextFunction) {
    try {
      const classSectionId = req.query.classSectionId as string | undefined;
      const csvData = await reportService.exportProhibitedStudentsCsv(classSectionId);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Danh_sach_sinh_vien_cam_thi.csv"');
      res.send(csvData);
    } catch (err) {
      next(err);
    }
  }

  // Xuất bảng ma trận điểm danh của lớp học phần
  async exportClassMatrixExcel(req: Request, res: Response, next: NextFunction) {
    try {
      const { classSectionId } = req.params;
      const buffer = await reportService.exportClassAttendanceMatrixExcel(classSectionId);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Bang_diem_danh_lop_${classSectionId}.xlsx"`);
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  }
}
