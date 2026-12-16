-- Smart Attendance | Khởi tạo cấu trúc trên project Supabase TEST mới.
-- Trong SQL Editor, chọn đúng project test rồi chạy toàn bộ file một lần.
-- Không chứa dữ liệu. Nếu có lỗi, toàn bộ thay đổi trong giao dịch sẽ bị hủy.
-- Giữ thứ tự cột từ Schema Visualizer. Enum, độ chính xác thời gian, chỉ mục
-- và hành vi của khóa ngoại được đối chiếu với backend/prisma/schema.prisma.
-- Prisma cung cấp id và updated_at. Khi nhập dữ liệu cũ, giữ nguyên các giá trị này.

BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    RAISE EXCEPTION 'Đã có bảng public.users. Hãy kiểm tra lại project và chỉ chạy file trên DB test mới.';
  END IF;
END
$guard$;

-- 1. Các kiểu liệt kê
CREATE TYPE public."UserRole" AS ENUM ('ADMIN', 'TEACHER', 'STUDENT');
CREATE TYPE public."AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE');
CREATE TYPE public."SessionStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE public."EnrollmentStatus" AS ENUM ('STUDYING', 'PROHIBITED_EXAM', 'DROPPED');
CREATE TYPE public."WarningLevel" AS ENUM ('YELLOW', 'ORANGE', 'RED', 'DROP_RISK');
CREATE TYPE public."LeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE public."ScheduleChangeType" AS ENUM ('RESCHEDULE', 'SUBSTITUTE');
CREATE TYPE public."ScheduleChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE public."ViolationType" AS ENUM ('GPS_OUT_OF_RANGE', 'DUPLICATE_IP', 'DUPLICATE_DEVICE');

-- 2. Bảng và khóa chính
CREATE TABLE public."users" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "avatar" TEXT,
  "role" public."UserRole" NOT NULL DEFAULT 'STUDENT',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."faculties" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "faculties_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."teachers" (
  "id" TEXT NOT NULL,
  "teacher_code" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "title" TEXT,
  "faculty_id" TEXT,
  "user_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "teachers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."students" (
  "id" TEXT NOT NULL,
  "student_code" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "class_name" TEXT NOT NULL,
  "major" TEXT NOT NULL,
  "academic_year" TEXT NOT NULL,
  "user_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."courses" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "credits" INTEGER NOT NULL DEFAULT 3,
  "total_sessions" INTEGER NOT NULL DEFAULT 15,
  "max_absent_allowed" INTEGER NOT NULL DEFAULT 3,
  "faculty_id" TEXT,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "max_excused_allowed" INTEGER NOT NULL DEFAULT 2,
  CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."semesters" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "academic_year" TEXT NOT NULL,
  "start_date" TIMESTAMP(3) NOT NULL,
  "end_date" TIMESTAMP(3) NOT NULL,
  "is_current" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "semesters_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."class_sections" (
  "id" TEXT NOT NULL,
  "section_code" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "semester_id" TEXT NOT NULL,
  "teacher_id" TEXT NOT NULL,
  "room" TEXT NOT NULL,
  "day_of_week" INTEGER NOT NULL,
  "start_period" INTEGER NOT NULL DEFAULT 1,
  "end_period" INTEGER NOT NULL DEFAULT 3,
  "max_students" INTEGER NOT NULL DEFAULT 50,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "class_sections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."enrollments" (
  "id" TEXT NOT NULL,
  "class_section_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "status" public."EnrollmentStatus" NOT NULL DEFAULT 'STUDYING',
  "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."attendance_sessions" (
  "id" TEXT NOT NULL,
  "class_section_id" TEXT NOT NULL,
  "session_number" INTEGER NOT NULL,
  "session_date" TIMESTAMP(3) NOT NULL,
  "topic" TEXT,
  "status" public."SessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "end_period_override" INTEGER,
  "is_makeup" BOOLEAN NOT NULL DEFAULT false,
  "makeup_for_session_id" TEXT,
  "room_override" TEXT,
  "start_period_override" INTEGER,
  "substitute_teacher_id" TEXT,
  CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."attendance_records" (
  "id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "status" public."AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
  "note" TEXT,
  "marked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "checkin_ip" TEXT,
  "checkin_lat" DOUBLE PRECISION,
  "checkin_lng" DOUBLE PRECISION,
  "device_hash" TEXT,
  "is_flagged" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."early_warnings" (
  "id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "class_section_id" TEXT NOT NULL,
  "week_number" INTEGER NOT NULL,
  "absent_count" INTEGER NOT NULL,
  "total_sessions" INTEGER NOT NULL,
  "warning_level" public."WarningLevel" NOT NULL DEFAULT 'YELLOW',
  "reason" TEXT NOT NULL,
  "is_resolved" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "early_warnings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."warning_rule_configs" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL DEFAULT 'Quy chế đào tạo chuẩn',
  "max_absent_percent" DOUBLE PRECISION NOT NULL DEFAULT 20.0,
  "consecutive_absent_max" INTEGER NOT NULL DEFAULT 3,
  "midterm_checkpoint_week" INTEGER NOT NULL DEFAULT 7,
  "midterm_max_absent" INTEGER NOT NULL DEFAULT 2,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "campus_lat" DOUBLE PRECISION NOT NULL DEFAULT 10.8700,
  "campus_lng" DOUBLE PRECISION NOT NULL DEFAULT 106.8030,
  "campus_radius_meters" INTEGER NOT NULL DEFAULT 300,
  "max_excused_allowed" INTEGER NOT NULL DEFAULT 2,
  CONSTRAINT "warning_rule_configs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."audit_logs" (
  "id" TEXT NOT NULL,
  "user_id" TEXT,
  "action" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT,
  "details" JSONB,
  "ip_address" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."leave_requests" (
  "id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "class_section_id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "proof_image_url" TEXT,
  "status" public."LeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
  "teacher_note" TEXT,
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."checkin_sessions" (
  "id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "teacher_id" TEXT NOT NULL,
  "secret_seed" TEXT NOT NULL,
  "rotation_seconds" INTEGER NOT NULL DEFAULT 45,
  "duration_minutes" INTEGER NOT NULL DEFAULT 15,
  "late_after_minutes" INTEGER NOT NULL DEFAULT 10,
  "center_lat" DOUBLE PRECISION NOT NULL,
  "center_lng" DOUBLE PRECISION NOT NULL,
  "radius_meters" INTEGER NOT NULL DEFAULT 300,
  "check_ip_enabled" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  -- Cột bổ sung cho chức năng đóng phiên QR/OTP của backend hiện tại.
  "attendance_changes" JSONB,
  CONSTRAINT "checkin_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."checkin_violations" (
  "id" TEXT NOT NULL,
  "checkin_session_id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "violation_type" public."ViolationType" NOT NULL,
  "details" TEXT NOT NULL,
  "ip_address" TEXT,
  "device_hash" TEXT,
  "lat" DOUBLE PRECISION,
  "lng" DOUBLE PRECISION,
  "distance_meters" INTEGER,
  "is_resolved" BOOLEAN NOT NULL DEFAULT false,
  "resolution_action" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "checkin_violations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."schedule_change_requests" (
  "id" TEXT NOT NULL,
  "class_section_id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "requested_by_teacher_id" TEXT NOT NULL,
  "change_type" public."ScheduleChangeType" NOT NULL,
  "reason" TEXT NOT NULL,
  "proposed_date" TIMESTAMP(3),
  "proposed_room" TEXT,
  "proposed_start_period" INTEGER,
  "proposed_end_period" INTEGER,
  "substitute_teacher_id" TEXT,
  "status" public."ScheduleChangeStatus" NOT NULL DEFAULT 'PENDING',
  "admin_note" TEXT,
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "schedule_change_requests_pkey" PRIMARY KEY ("id")
);

-- 3. Các chỉ mục duy nhất, gồm cả các khóa ghép dùng khi ghi danh và điểm danh
CREATE UNIQUE INDEX "users_email_key" ON public."users"("email");
CREATE UNIQUE INDEX "faculties_code_key" ON public."faculties"("code");
CREATE UNIQUE INDEX "teachers_teacher_code_key" ON public."teachers"("teacher_code");
CREATE UNIQUE INDEX "teachers_email_key" ON public."teachers"("email");
CREATE UNIQUE INDEX "teachers_user_id_key" ON public."teachers"("user_id");
CREATE UNIQUE INDEX "students_student_code_key" ON public."students"("student_code");
CREATE UNIQUE INDEX "students_email_key" ON public."students"("email");
CREATE UNIQUE INDEX "students_user_id_key" ON public."students"("user_id");
CREATE UNIQUE INDEX "courses_code_key" ON public."courses"("code");
CREATE UNIQUE INDEX "semesters_code_key" ON public."semesters"("code");
CREATE UNIQUE INDEX "class_sections_section_code_key" ON public."class_sections"("section_code");
CREATE UNIQUE INDEX "enrollments_class_section_id_student_id_key" ON public."enrollments"("class_section_id", "student_id");
CREATE UNIQUE INDEX "attendance_sessions_class_section_id_session_number_is_make_key" ON public."attendance_sessions"("class_section_id", "session_number", "is_makeup");
CREATE UNIQUE INDEX "attendance_records_session_id_student_id_key" ON public."attendance_records"("session_id", "student_id");
CREATE UNIQUE INDEX "leave_requests_student_id_session_id_key" ON public."leave_requests"("student_id", "session_id");
CREATE UNIQUE INDEX "early_warnings_student_id_class_section_id_week_number_key" ON public."early_warnings"("student_id", "class_section_id", "week_number");

-- 4. Khóa ngoại
ALTER TABLE public."teachers"
  ADD CONSTRAINT "teachers_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES public."faculties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."teachers"
  ADD CONSTRAINT "teachers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES public."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."students"
  ADD CONSTRAINT "students_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES public."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."courses"
  ADD CONSTRAINT "courses_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES public."faculties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."class_sections"
  ADD CONSTRAINT "class_sections_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES public."courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."class_sections"
  ADD CONSTRAINT "class_sections_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES public."semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."class_sections"
  ADD CONSTRAINT "class_sections_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES public."teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."enrollments"
  ADD CONSTRAINT "enrollments_class_section_id_fkey" FOREIGN KEY ("class_section_id") REFERENCES public."class_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."enrollments"
  ADD CONSTRAINT "enrollments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES public."students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."attendance_sessions"
  ADD CONSTRAINT "attendance_sessions_class_section_id_fkey" FOREIGN KEY ("class_section_id") REFERENCES public."class_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."attendance_sessions"
  ADD CONSTRAINT "attendance_sessions_substitute_teacher_id_fkey" FOREIGN KEY ("substitute_teacher_id") REFERENCES public."teachers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."attendance_records"
  ADD CONSTRAINT "attendance_records_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES public."attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."attendance_records"
  ADD CONSTRAINT "attendance_records_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES public."students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."leave_requests"
  ADD CONSTRAINT "leave_requests_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES public."students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."leave_requests"
  ADD CONSTRAINT "leave_requests_class_section_id_fkey" FOREIGN KEY ("class_section_id") REFERENCES public."class_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."leave_requests"
  ADD CONSTRAINT "leave_requests_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES public."attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."checkin_sessions"
  ADD CONSTRAINT "checkin_sessions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES public."attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."checkin_sessions"
  ADD CONSTRAINT "checkin_sessions_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES public."teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."checkin_violations"
  ADD CONSTRAINT "checkin_violations_checkin_session_id_fkey" FOREIGN KEY ("checkin_session_id") REFERENCES public."checkin_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."checkin_violations"
  ADD CONSTRAINT "checkin_violations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES public."students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."schedule_change_requests"
  ADD CONSTRAINT "schedule_change_requests_class_section_id_fkey" FOREIGN KEY ("class_section_id") REFERENCES public."class_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."schedule_change_requests"
  ADD CONSTRAINT "schedule_change_requests_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES public."attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."schedule_change_requests"
  ADD CONSTRAINT "schedule_change_requests_requested_by_teacher_id_fkey" FOREIGN KEY ("requested_by_teacher_id") REFERENCES public."teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."schedule_change_requests"
  ADD CONSTRAINT "schedule_change_requests_substitute_teacher_id_fkey" FOREIGN KEY ("substitute_teacher_id") REFERENCES public."teachers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."early_warnings"
  ADD CONSTRAINT "early_warnings_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES public."students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."early_warnings"
  ADD CONSTRAINT "early_warnings_class_section_id_fkey" FOREIGN KEY ("class_section_id") REFERENCES public."class_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."audit_logs"
  ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES public."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 5. Backend truy cập trực tiếp bằng Prisma. Bật RLS trên các bảng test
-- và không cấp quyền đọc dữ liệu sinh viên qua các policy phía trình duyệt.
ALTER TABLE public."users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."faculties" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."teachers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."students" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."courses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."semesters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."class_sections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."enrollments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."attendance_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."attendance_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."early_warnings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."warning_rule_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."leave_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."checkin_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."checkin_violations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."schedule_change_requests" ENABLE ROW LEVEL SECURITY;

COMMIT;
