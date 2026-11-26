import { Router } from 'express';
import { AnalyticsController } from '../controllers/analytics.controller';
import { authenticate } from '../middleware/authenticate';

const router = Router();
const controller = new AnalyticsController();

router.get('/overview', authenticate, controller.getOverview.bind(controller));
router.get('/problematic-courses', authenticate, controller.getProblematicCourses.bind(controller));
router.get('/problematic-teachers-classes', authenticate, controller.getProblematicTeachersAndClasses.bind(controller));
router.get('/trends', authenticate, controller.getAttendanceTrends.bind(controller));
router.get('/time-slots', authenticate, controller.getTimeSlotAnalysis.bind(controller));

export default router;
