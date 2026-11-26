import { Router } from 'express';
import { ReportController } from '../controllers/report.controller';
import { authenticate } from '../middleware/authenticate';

const router = Router();
const controller = new ReportController();

router.get('/prohibited-excel', authenticate, controller.exportProhibitedExcel.bind(controller));
router.get('/prohibited-csv', authenticate, controller.exportProhibitedCsv.bind(controller));
router.get('/class-matrix/:classSectionId', authenticate, controller.exportClassMatrixExcel.bind(controller));

export default router;
