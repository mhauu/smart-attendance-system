import { Router } from 'express';
import { AttendanceController } from '../controllers/attendance.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';

const router = Router();
const controller = new AttendanceController();

router.get('/session/:sessionId', authenticate, controller.getSessionAttendance.bind(controller));
router.post(
  '/session/:sessionId/batch',
  authenticate,
  authorize('ADMIN', 'TEACHER'),
  controller.saveBatchAttendance.bind(controller)
);
router.post(
  '/session/:sessionId/single',
  authenticate,
  authorize('ADMIN', 'TEACHER'),
  controller.updateSingleAttendance.bind(controller)
);

export default router;
