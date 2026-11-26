import { Router } from 'express';
import authRoutes from './auth.routes';
import academicRoutes from './academic.routes';
import attendanceRoutes from './attendance.routes';
import warningRoutes from './warning.routes';
import analyticsRoutes from './analytics.routes';
import reportRoutes from './report.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/academic', academicRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/warnings', warningRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/reports', reportRoutes);

export default router;
