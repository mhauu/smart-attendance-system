import { Router } from 'express';
import { CheckinController } from '../controllers/checkin.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize, authorizeAdminOrTeacher } from '../middleware/authorize';

const router = Router();
const controller = new CheckinController();

router.use(authenticate);

// Giảng viên / Admin mở, xem live, đóng phiên điểm danh và xử lý vi phạm
router.post('/open', authorizeAdminOrTeacher, (req, res, next) =>
  controller.openSession(req, res, next)
);
router.get('/:checkinSessionId/live', authorizeAdminOrTeacher, (req, res, next) =>
  controller.getLiveState(req, res, next)
);
router.post('/:checkinSessionId/close', authorizeAdminOrTeacher, (req, res, next) =>
  controller.closeSession(req, res, next)
);
router.patch('/violations/:violationId/resolve', authorizeAdminOrTeacher, (req, res, next) =>
  controller.resolveViolation(req, res, next)
);

// Sinh viên xem phiên đang mở và thực hiện điểm danh QR/OTP
router.get('/student/active', authorize('STUDENT'), (req, res, next) =>
  controller.getStudentActive(req, res, next)
);
router.post('/student/submit', authorize('STUDENT'), (req, res, next) =>
  controller.submitStudentCheckin(req, res, next)
);

export default router;
