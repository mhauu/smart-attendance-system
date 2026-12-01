import { Router } from 'express';
import { ScheduleChangeController } from '../controllers/scheduleChange.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';

const router = Router();
const controller = new ScheduleChangeController();

router.use(authenticate);

// Tất cả vai trò đều xem được theo phạm vi (Admin: tất cả, GV: của mình/dạy thay, SV: lịch đổi đã duyệt của lớp mình)
router.get('/', (req, res, next) => controller.list(req, res, next));

// Giảng viên tạo đơn xin đổi lịch / dạy thay
router.post('/', authorize('TEACHER'), (req, res, next) => controller.create(req, res, next));

// Phòng Đào tạo (Admin) duyệt hoặc từ chối
router.patch('/:id/review', authorize('ADMIN'), (req, res, next) =>
  controller.review(req, res, next)
);

export default router;
