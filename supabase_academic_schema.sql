-- ============================================================================
-- HỆ THỐNG ĐIỂM DANH SINH VIÊN & PHÂN TÍCH CẢNH BÁO HỌC VỤ
-- STUDENT ATTENDANCE & ACADEMIC ANALYTICS SYSTEM
-- Supabase / PostgreSQL DDL Script
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ENUMS
DO $$ BEGIN
  CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'TEACHER', 'STUDENT');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SessionStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "EnrollmentStatus" AS ENUM ('STUDYING', 'PROHIBITED_EXAM', 'DROPPED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "WarningLevel" AS ENUM ('YELLOW', 'ORANGE', 'RED', 'DROP_RISK');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 2. TABLES

-- Bảng người dùng (Admin, Giảng viên, Sinh viên)
CREATE TABLE IF NOT EXISTS "users" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "email" VARCHAR(255) UNIQUE NOT NULL,
  "password_hash" VARCHAR(255) NOT NULL,
  "full_name" VARCHAR(255) NOT NULL,
  "avatar" VARCHAR(500),
  "role" "UserRole" NOT NULL DEFAULT 'STUDENT',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Khoa / Bộ môn
CREATE TABLE IF NOT EXISTS "faculties" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "code" VARCHAR(50) UNIQUE NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Giảng viên
CREATE TABLE IF NOT EXISTS "teachers" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "teacher_code" VARCHAR(50) UNIQUE NOT NULL,
  "full_name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) UNIQUE NOT NULL,
  "phone" VARCHAR(50),
  "title" VARCHAR(100),
  "faculty_id" UUID REFERENCES "faculties"("id") ON DELETE SET NULL,
  "user_id" UUID UNIQUE REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Sinh viên
CREATE TABLE IF NOT EXISTS "students" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "student_code" VARCHAR(50) UNIQUE NOT NULL,
  "full_name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) UNIQUE NOT NULL,
  "phone" VARCHAR(50),
  "class_name" VARCHAR(100) NOT NULL,
  "major" VARCHAR(255) NOT NULL,
  "academic_year" VARCHAR(50) NOT NULL,
  "user_id" UUID UNIQUE REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Môn học
CREATE TABLE IF NOT EXISTS "courses" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "code" VARCHAR(50) UNIQUE NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "credits" INT NOT NULL DEFAULT 3,
  "total_sessions" INT NOT NULL DEFAULT 15,
  "max_absent_allowed" INT NOT NULL DEFAULT 3,
  "faculty_id" UUID REFERENCES "faculties"("id") ON DELETE SET NULL,
  "description" TEXT,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Học kỳ
CREATE TABLE IF NOT EXISTS "semesters" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "code" VARCHAR(50) UNIQUE NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "academic_year" VARCHAR(50) NOT NULL,
  "start_date" TIMESTAMP WITH TIME ZONE NOT NULL,
  "end_date" TIMESTAMP WITH TIME ZONE NOT NULL,
  "is_current" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Lớp học phần
CREATE TABLE IF NOT EXISTS "class_sections" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "section_code" VARCHAR(100) UNIQUE NOT NULL,
  "course_id" UUID NOT NULL REFERENCES "courses"("id") ON DELETE CASCADE,
  "semester_id" UUID NOT NULL REFERENCES "semesters"("id") ON DELETE CASCADE,
  "teacher_id" UUID NOT NULL REFERENCES "teachers"("id") ON DELETE CASCADE,
  "room" VARCHAR(100) NOT NULL,
  "day_of_week" INT NOT NULL,
  "start_period" INT NOT NULL DEFAULT 1,
  "end_period" INT NOT NULL DEFAULT 3,
  "max_students" INT NOT NULL DEFAULT 50,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Đăng ký học phần (Sinh viên trong lớp)
CREATE TABLE IF NOT EXISTS "enrollments" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "class_section_id" UUID NOT NULL REFERENCES "class_sections"("id") ON DELETE CASCADE,
  "student_id" UUID NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "status" "EnrollmentStatus" NOT NULL DEFAULT 'STUDYING',
  "enrolled_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "notes" TEXT,
  CONSTRAINT "unique_class_student" UNIQUE ("class_section_id", "student_id")
);

-- Bảng Buổi học / Tuần học
CREATE TABLE IF NOT EXISTS "attendance_sessions" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "class_section_id" UUID NOT NULL REFERENCES "class_sections"("id") ON DELETE CASCADE,
  "session_number" INT NOT NULL,
  "session_date" TIMESTAMP WITH TIME ZONE NOT NULL,
  "topic" VARCHAR(500),
  "status" "SessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT "unique_class_session" UNIQUE ("class_section_id", "session_number")
);

-- Bảng Bản ghi điểm danh của từng SV theo buổi
CREATE TABLE IF NOT EXISTS "attendance_records" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "session_id" UUID NOT NULL REFERENCES "attendance_sessions"("id") ON DELETE CASCADE,
  "student_id" UUID NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "status" "AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
  "note" TEXT,
  "marked_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT "unique_session_student" UNIQUE ("session_id", "student_id")
);

-- Bảng Cảnh báo học vụ sớm (Early Warning System)
CREATE TABLE IF NOT EXISTS "early_warnings" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "student_id" UUID NOT NULL REFERENCES "students"("id") ON DELETE CASCADE,
  "class_section_id" UUID NOT NULL REFERENCES "class_sections"("id") ON DELETE CASCADE,
  "week_number" INT NOT NULL,
  "absent_count" INT NOT NULL,
  "total_sessions" INT NOT NULL,
  "warning_level" "WarningLevel" NOT NULL DEFAULT 'YELLOW',
  "reason" TEXT NOT NULL,
  "is_resolved" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT "unique_student_class_week" UNIQUE ("student_id", "class_section_id", "week_number")
);

-- Bảng Cấu hình quy tắc cảnh báo
CREATE TABLE IF NOT EXISTS "warning_rule_configs" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "name" VARCHAR(255) NOT NULL DEFAULT 'Quy chế đào tạo chuẩn',
  "max_absent_percent" DOUBLE PRECISION NOT NULL DEFAULT 20.0,
  "consecutive_absent_max" INT NOT NULL DEFAULT 3,
  "midterm_checkpoint_week" INT NOT NULL DEFAULT 7,
  "midterm_max_absent" INT NOT NULL DEFAULT 2,
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Bảng Nhật ký kiểm toán
CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "action" VARCHAR(100) NOT NULL,
  "entity_type" VARCHAR(100) NOT NULL,
  "entity_id" VARCHAR(100),
  "details" JSONB,
  "ip_address" VARCHAR(100),
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- 3. INDEXES
CREATE INDEX IF NOT EXISTS "idx_students_code" ON "students"("student_code");
CREATE INDEX IF NOT EXISTS "idx_teachers_code" ON "teachers"("teacher_code");
CREATE INDEX IF NOT EXISTS "idx_courses_code" ON "courses"("code");
CREATE INDEX IF NOT EXISTS "idx_class_sections_course" ON "class_sections"("course_id");
CREATE INDEX IF NOT EXISTS "idx_class_sections_teacher" ON "class_sections"("teacher_id");
CREATE INDEX IF NOT EXISTS "idx_enrollments_student" ON "enrollments"("student_id");
CREATE INDEX IF NOT EXISTS "idx_attendance_sessions_class" ON "attendance_sessions"("class_section_id");
CREATE INDEX IF NOT EXISTS "idx_attendance_records_student" ON "attendance_records"("student_id");
CREATE INDEX IF NOT EXISTS "idx_early_warnings_student" ON "early_warnings"("student_id");
CREATE INDEX IF NOT EXISTS "idx_early_warnings_class" ON "early_warnings"("class_section_id");
