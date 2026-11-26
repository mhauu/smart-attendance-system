import { Router } from 'express';
import { AcademicController } from '../controllers/academic.controller';
import { authenticate } from '../middleware/authenticate';

const router = Router();
const controller = new AcademicController();

router.get('/semesters', authenticate, controller.getSemesters.bind(controller));
router.get('/faculties', authenticate, controller.getFaculties.bind(controller));
router.get('/courses', authenticate, controller.getCourses.bind(controller));
router.get('/teachers', authenticate, controller.getTeachers.bind(controller));
router.get('/students', authenticate, controller.getStudents.bind(controller));
router.get('/classes', authenticate, controller.getClassSections.bind(controller));
router.get('/classes/:id', authenticate, controller.getClassSectionDetail.bind(controller));
router.get('/students/:id/profile', authenticate, controller.getStudentProfile.bind(controller));

export default router;
