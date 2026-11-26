import { Router } from 'express';
import { WarningController } from '../controllers/warning.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';

const router = Router();
const controller = new WarningController();

router.get('/', authenticate, controller.getWarnings.bind(controller));
router.get('/summary', authenticate, controller.getWarningSummary.bind(controller));
router.patch('/:id/resolve', authenticate, authorize('ADMIN', 'TEACHER'), controller.resolveWarning.bind(controller));

export default router;
