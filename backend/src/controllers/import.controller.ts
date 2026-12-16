import { Request, Response, NextFunction } from 'express';
import { cancelImport, currentImport, executeImport, prepareImport } from '../services/import-jobs';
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

  preview(req: Request, res: Response) {
    if (!req.file) return sendBadRequest(res, 'Vui lòng tải lên file Excel (.xlsx hoặc .xls).');
    const job = prepareImport(req.user!.id, req.file);
    return sendSuccess(res, job, 'Đã nhận file Excel.', 202);
  }

  execute(req: Request, res: Response) {
    const job = executeImport(req.user!.id, req.body?.jobId, req.body?.semesterId);
    return sendSuccess(res, job, 'Đã xếp lịch import.', 202);
  }

  current(req: Request, res: Response) {
    res.set('Cache-Control', 'no-store');
    const job = currentImport(req.user!.id);
    if (job && job.phase !== 'preview' && ['queued', 'running', 'cancelling'].includes(job.status)) {
      return sendSuccess(res, {
        ...job,
        preview: { summary: job.preview?.summary },
        stats: job.stats && { ...job.stats, warnings: [] },
      });
    }
    return sendSuccess(res, job);
  }

  cancel(req: Request, res: Response) {
    return sendSuccess(res, cancelImport(req.user!.id, req.params.id));
  }
}
