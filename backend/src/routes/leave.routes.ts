import { Router } from 'express';
import { LeaveController } from '../controllers/leave.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize, authorizeAdminOrTeacher } from '../middleware/authorize';
import { uploadProofImage } from '../middleware/upload';

const router = Router();
const controller = new LeaveController();

router.use(authenticate);

// Danh sách đơn xin nghỉ (lọc theo vai trò)
router.get('/', (req, res, next) => controller.list(req, res, next));

// Sinh viên xem hạn mức nghỉ có phép theo lớp học phần
router.get('/quota/:classSectionId', authorize('STUDENT'), (req, res, next) =>
  controller.getQuota(req, res, next)
);

// Sinh viên nộp đơn xin nghỉ kèm ảnh minh chứng
router.post('/', authorize('STUDENT'), uploadProofImage.single('proofImage'), (req, res, next) =>
  controller.create(req, res, next)
);

// Giảng viên / Admin duyệt hoặc từ chối đơn
router.patch('/:id/review', authorizeAdminOrTeacher, (req, res, next) =>
  controller.review(req, res, next)
);

export default router;
