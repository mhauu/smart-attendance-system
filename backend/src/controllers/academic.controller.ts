import { Request, Response, NextFunction } from 'express';
import { AcademicService } from '../services/academic.service';
import { sendSuccess } from '../utils/response';

const academicService = new AcademicService();

export class AcademicController {
  async getSemesters(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await academicService.getSemesters();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getFaculties(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await academicService.getFaculties();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getCourses(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await academicService.getCourses();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getTeachers(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await academicService.getTeachers();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getStudents(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await academicService.getStudents({
        search: req.query.search as string,
        className: req.query.className as string,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getClassSections(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user;
      const filters: any = {
        semesterId: req.query.semesterId as string,
      };

      if (user?.role === 'TEACHER') {
        filters.teacherId = user.teacherId;
      } else if (user?.role === 'STUDENT') {
        filters.studentId = user.studentId;
      } else {
        if (req.query.teacherId) filters.teacherId = req.query.teacherId as string;
        if (req.query.studentId) filters.studentId = req.query.studentId as string;
      }

      const data = await academicService.getClassSections(filters);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getClassSectionDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await academicService.getClassSectionDetail(req.params.id);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }

  async getStudentProfile(req: Request, res: Response, next: NextFunction) {
    try {
      let studentId = req.params.id;
      if (req.user?.role === 'STUDENT' && req.user.studentId) {
        studentId = req.user.studentId;
      }
      const data = await academicService.getStudentProfile(studentId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
}
