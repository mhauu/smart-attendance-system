import { Request, Response, NextFunction } from 'express';
import { ImportService } from '../services/import.service';
import { sendSuccess, sendBadRequest } from '../utils/response';

const importService = new ImportService();

export class ImportController {
  async downloadTemplate(_req: Request, res: Response, next: NextFunction) {
    try {
      const buffer = importService.generateTemplateWorkbook();
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="mau-import-lop-va-sinhvien.xlsx"'
      );
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  }

  async preview(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file?.buffer) {
        return sendBadRequest(res, 'Vui lòng tải lên file Excel (.xlsx hoặc .xls).');
      }
      const data = importService.parseAndValidateWorkbook(req.file.buffer);
      sendSuccess(res, data, 'Phân tích file Excel thành công.');
    } catch (error) {
      next(error);
    }
  }

  async execute(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file?.buffer) {
        return sendBadRequest(res, 'Vui lòng tải lên file Excel (.xlsx hoặc .xls).');
      }
      const semesterId = req.body?.semesterId as string | undefined;
      const result = await importService.executeImport(req.file.buffer, semesterId);
      sendSuccess(res, result, 'Import dữ liệu 2 Sheet vào hệ thống thành công!');
    } catch (error) {
      next(error);
    }
  }
}
