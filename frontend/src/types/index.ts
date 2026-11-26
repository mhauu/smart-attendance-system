export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export type AttendanceStatus =
  | 'PRESENT'           // Có mặt
  | 'LATE'              // Đi trễ
  | 'EXCUSED_ABSENCE'   // Vắng có phép
  | 'UNEXCUSED_ABSENCE'; // Vắng không phép

export type SessionStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type EnrollmentStatus = 'STUDYING' | 'PROHIBITED_EXAM' | 'DROPPED';
export type WarningLevel = 'YELLOW' | 'ORANGE' | 'RED' | 'DROP_RISK';

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatar?: string;
  role: UserRole;
  teacherId?: string;
  studentId?: string;
  teacherProfile?: Teacher;
  studentProfile?: Student;
}

export interface Teacher {
  id: string;
  teacherCode: string;
  fullName: string;
  email: string;
  phone?: string;
  title?: string;
  faculty?: { id: string; name: string; code: string };
  _count?: { classSections: number };
}

export interface Student {
  id: string;
  studentCode: string;
  fullName: string;
  email: string;
  phone?: string;
  className: string;
  major: string;
  academicYear: string;
  _count?: { enrollments: number; earlyWarnings: number };
}

export interface Course {
  id: string;
  code: string;
  name: string;
  credits: number;
  totalSessions: number;
  maxAbsentAllowed: number;
  facultyId?: string;
  faculty?: { id: string; code: string; name: string };
  _count?: { classSections: number };
}

export interface Semester {
  id: string;
  code: string;
  name: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface ClassSection {
  id: string;
  sectionCode: string;
  courseId: string;
  semesterId: string;
  teacherId: string;
  room: string;
  dayOfWeek: number;
  startPeriod: number;
  endPeriod: number;
  maxStudents: number;
  course: Course;
  semester?: Semester;
  teacher: Teacher;
  _count?: {
    enrollments: number;
    sessions: number;
    earlyWarnings: number;
  };
  enrollments?: Array<{
    id: string;
    status: EnrollmentStatus;
    student: Student;
  }>;
  sessions?: AttendanceSession[];
}

export interface AttendanceSession {
  id: string;
  classSectionId: string;
  sessionNumber: number;
  sessionDate: string;
  topic?: string;
  status: SessionStatus;
  records?: AttendanceRecord[];
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  note?: string;
  markedAt: string;
  student?: Student;
}

export interface EarlyWarning {
  id: string;
  studentId: string;
  classSectionId: string;
  weekNumber: number;
  absentCount: number;
  totalSessions: number;
  warningLevel: WarningLevel;
  reason: string;
  isResolved: boolean;
  createdAt: string;
  student: Student;
  classSection: {
    id: string;
    sectionCode: string;
    room: string;
    course: { id: string; code: string; name: string; totalSessions: number };
    teacher: { id: string; fullName: string };
  };
}

export interface AnalyticsOverview {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  totalCourses: number;
  attendanceRate: number;
  absentRate: number;
  lateRate: number;
  atRiskCount: number;
  prohibitedCount: number;
  totalRecords: number;
}

export interface ProblematicCourse {
  courseId: string;
  code: string;
  name: string;
  credits: number;
  totalClasses: number;
  totalEnrollments: number;
  totalProhibited: number;
  attendanceRate: number;
  absentRate: number;
  lateRate: number;
  status: string;
  issueTag: string;
  recommendation: string;
}

export interface ProblematicClass {
  classSectionId: string;
  sectionCode: string;
  courseName: string;
  courseCode: string;
  teacherName: string;
  teacherCode: string;
  room: string;
  dayOfWeek: number;
  startPeriod: number;
  totalStudents: number;
  attendanceRate: number;
  absentRate: number;
  prohibitedCount: number;
  atRiskCount: number;
  hasMidtermDropOff: boolean;
  issueLevel: 'NORMAL' | 'WARNING' | 'HIGH';
  diagnosis: string;
}

export interface WeeklyTrend {
  week: string;
  weekNumber: number;
  attendanceRate: number;
  absentRate: number;
  lateRate: number;
  totalRecords: number;
}
