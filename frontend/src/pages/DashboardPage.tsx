import React, { useState, useEffect, Suspense } from 'react';
import { useAuthStore } from '../stores/authStore';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { SemesterProgress } from '../components/SemesterProgress';
import { Semester } from '../types';
import {
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Clock,
  ArrowRight,
  Compass,
  BookOpen,
} from 'lucide-react';

const Campus3DScene = React.lazy(() =>
  import('../components/Campus3DScene').then((mod) => ({ default: mod.Campus3DScene }))
);

export const DashboardPage: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any>(null);
  const [classes, setClasses] = useState<any[]>([]);
  const [warnings, setWarnings] = useState<any[]>([]);
  const [semester, setSemester] = useState<Semester | null>(null);
  const [currentWeek, setCurrentWeek] = useState<number>(10);
  const [studentStats, setStudentStats] = useState<any>(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (user?.role === 'STUDENT') {
          const [profileRes, semRes] = await Promise.all([
            api.get(`/academic/students/${user.studentId || user.id}/profile`),
            api.get('/academic/semesters'),
          ]);
          setStudentStats(profileRes.data.data);
          const sems: Semester[] = semRes.data.data || [];
          setSemester(sems.find((s) => s.isCurrent) || sems[0] || null);
        } else {
          const [overviewRes, classesRes, warningsRes, semRes, trendsRes] = await Promise.all([
            api.get('/analytics/overview'),
            api.get('/academic/classes'),
            api.get('/warnings?isResolved=false'),
            api.get('/academic/semesters'),
            api.get('/analytics/trends'),
          ]);
          setOverview(overviewRes.data.data);
          setClasses(classesRes.data.data || []);
          setWarnings(warningsRes.data.data || []);
          const sems: Semester[] = semRes.data.data || [];
          setSemester(sems.find((s) => s.isCurrent) || sems[0] || null);
          const trends = trendsRes.data.data || [];
          if (trends.length > 0) {
            setCurrentWeek(trends[trends.length - 1].weekNumber || trends.length);
          }
        }
      } catch (err) {
        console.error('Lỗi tải dữ liệu dashboard:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user]);

  if (loading) {
    return <LoadingSpinner message="Đang tải dữ liệu học vụ..." />;
  }

  // ==================== STUDENT DASHBOARD ====================
  if (user?.role === 'STUDENT') {
    const stats = studentStats?.courseStats || [];
    const studentWarnings = studentStats?.student?.earlyWarnings || [];

    return (
      <div className="space-y-6">
        <div className="bg-[#A8D0E6]/35 border border-[#A8D0E6] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#374785]">
              {semester?.name || 'Cổng Sinh viên'}
            </span>
            <h2 className="text-xl font-bold text-[#24305E] mt-0.5">
              Xin chào, {user.fullName}
            </h2>
            <p className="text-xs text-[#374785] mt-1">
              Theo dõi tình trạng chuyên cần, số buổi nghỉ còn lại và cảnh báo học vụ theo từng môn học.
            </p>
          </div>
          <Link
            to="/warnings"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#24305E] hover:bg-[#374785] text-white text-xs font-bold rounded-lg transition-colors shrink-0"
          >
            <AlertTriangle className="w-4 h-4 text-[#F8E9A1]" />
            <span>Xem cảnh báo cá nhân ({studentWarnings.length})</span>
          </Link>
        </div>

        {studentWarnings.length > 0 && (
          <div className="p-4 bg-[#F8E9A1]/40 border border-[#F8E9A1] rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F76C6C] shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-[#24305E]">
                Lưu ý học vụ: Bạn hiện có {studentWarnings.length} cảnh báo chuyên cần
              </h4>
              <p className="text-xs text-[#374785] mt-1">
                Quy chế đào tạo quy định sinh viên vắng quá 20% số buổi học sẽ bị cấm thi cuối kỳ. Vui lòng kiểm tra kỹ bên dưới.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {stats.map((course: any) => (
            <div
              key={course.classSectionId}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm relative overflow-hidden flex flex-col justify-between"
            >
              {course.isProhibited && (
                <div className="absolute top-0 right-0 bg-[#F76C6C] text-white text-[10px] font-bold px-3 py-1 rounded-bl-lg">
                  CẤM THI
                </div>
              )}

              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-[#374785] mb-1">
                  <span>{course.courseCode}</span>
                  <span>•</span>
                  <span>{course.sectionCode}</span>
                </div>
                <h3 className="text-base font-bold text-[#24305E] leading-snug mb-1">{course.courseName}</h3>
                <p className="text-xs text-slate-500 mb-4">Giảng viên: {course.teacherName}</p>

                <div className="space-y-1.5 mb-4">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-600">Tỷ lệ chuyên cần</span>
                    <span
                      className={`font-bold ${
                        course.attendanceRate >= 80 ? 'text-emerald-700' : 'text-[#F76C6C]'
                      }`}
                    >
                      {course.attendanceRate}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        course.attendanceRate >= 80 ? 'bg-[#374785]' : 'bg-[#F76C6C]'
                      }`}
                      style={{ width: `${course.attendanceRate}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-lg text-center text-xs border border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px]">Có mặt</span>
                  <span className="font-bold text-emerald-700">{course.presentCount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Đi trễ</span>
                  <span className="font-bold text-amber-600">{course.lateCount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Vắng / Tối đa</span>
                  <span
                    className={`font-bold ${
                      course.unexcusedCount >= 2 ? 'text-[#F76C6C]' : 'text-[#24305E]'
                    }`}
                  >
                    {course.unexcusedCount} / {course.maxAbsentAllowed}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ==================== TEACHER & ADMIN DASHBOARD ====================
  return (
    <div className="space-y-6">
      {/* SECTION A: INTERACTIVE 3D CAMPUS HERO */}
      <section className="bg-[#A8D0E6] rounded-xl border border-[#8ec1de] overflow-hidden shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Panel: Welcome & Context */}
          <div className="lg:col-span-4 p-6 flex flex-col justify-between bg-white/90 backdrop-blur-sm border-b lg:border-b-0 lg:border-r border-[#A8D0E6]/60">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#24305E] text-[#F8E9A1] text-[10px] font-bold uppercase tracking-wider mb-3">
                <Compass className="w-3.5 h-3.5" />
                <span>3D Interactive Campus</span>
              </div>
              <h2 className="text-xl font-bold text-[#24305E] leading-snug">
                Xin chào, {user?.fullName}
              </h2>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Hệ thống quản trị điểm danh và phân tích cảnh báo học vụ. Bạn có thể xoay, thu phóng khuôn viên 3D và nhấp trực tiếp vào từng tòa nhà để điều hướng nhanh.
              </p>

              <div className="mt-4 space-y-2 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-slate-200/70">
                  <span className="text-slate-500">Học kỳ hiện hành</span>
                  <span className="font-bold text-[#24305E]">{semester?.name || 'Học kỳ 1'}</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-200/70">
                  <span className="text-slate-500">Tuần học hiện tại</span>
                  <span className="font-bold text-[#374785]">Tuần {currentWeek} / 15</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500">Tỷ lệ chuyên cần toàn hệ thống</span>
                  <span className="font-bold text-emerald-700">{overview?.attendanceRate ?? 0}%</span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                to="/attendance"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#374785] hover:bg-[#24305E] text-white text-xs font-bold rounded-lg transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Mở Điểm danh</span>
              </Link>
              <Link
                to="/warnings"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-[#F76C6C] hover:bg-[#e55959] text-white text-xs font-bold rounded-lg transition-colors"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Cảnh báo ({warnings.length})</span>
              </Link>
            </div>
          </div>

          {/* Right Panel: Real Interactive 3D Campus */}
          <div className="lg:col-span-8 h-[320px] sm:h-[380px] relative">
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center bg-[#A8D0E6] text-[#24305E] text-xs font-semibold">
                  Đang khởi tạo mô hình Khuôn viên Đại học 3D...
                </div>
              }
            >
              <Campus3DScene onNavigate={(route) => navigate(route)} />
            </Suspense>

            <div className="pointer-events-none absolute bottom-3 left-3 bg-[#24305E]/85 text-white text-[10px] font-medium px-3 py-1.5 rounded-lg backdrop-blur-sm">
              Kéo chuột để xoay • Cuộn để thu phóng • Nhấp vào tòa nhà để mở chức năng
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B: SEMESTER PROGRESS */}
      <SemesterProgress semester={semester} currentWeek={currentWeek} totalWeeks={15} />

      {/* SECTION C: ACADEMIC OVERVIEW (Compact Institutional Strip) */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#24305E]">Chỉ số Tổng quan Học vụ</h3>
          <Link to="/analytics" className="text-xs font-semibold text-[#374785] hover:underline flex items-center gap-1">
            Phân tích chuyên sâu <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          <div className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase block">Chuyên cần</span>
            <span className="text-xl font-bold text-[#24305E] mt-1 block">{overview?.attendanceRate ?? 0}%</span>
            <span className="text-[11px] text-emerald-700 font-medium">Tỉ lệ đi học</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase block">Sinh viên</span>
            <span className="text-xl font-bold text-[#24305E] mt-1 block">{overview?.totalStudents ?? 0}</span>
            <span className="text-[11px] text-slate-500">Đang theo học</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase block">Lớp học phần</span>
            <span className="text-xl font-bold text-[#24305E] mt-1 block">{overview?.totalClasses ?? 0}</span>
            <span className="text-[11px] text-slate-500">{overview?.totalCourses ?? 0} môn học</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase block">Nguy cơ cao</span>
            <span className="text-xl font-bold text-amber-600 mt-1 block">{overview?.atRiskCount ?? 0}</span>
            <span className="text-[11px] text-slate-500">Vắng cận ngưỡng</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase block">Bị cấm thi</span>
            <span className="text-xl font-bold text-[#F76C6C] mt-1 block">{overview?.prohibitedCount ?? 0}</span>
            <span className="text-[11px] text-[#F76C6C] font-medium">Vắng &ge; 20%</span>
          </div>
          <div className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase block">Chờ xử lý</span>
            <span className="text-xl font-bold text-[#374785] mt-1 block">{warnings.length}</span>
            <span className="text-[11px] text-slate-500">Cảnh báo học vụ</span>
          </div>
        </div>
      </section>

      {/* SECTION D & E: COURSE SECTIONS + ACADEMIC ALERTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Course Section Overview */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#374785]" />
              <h3 className="text-sm font-bold text-[#24305E]">
                {user?.role === 'TEACHER' ? 'Lớp học phần phụ trách' : 'Danh sách Lớp học phần'}
              </h3>
            </div>
            <Link to="/classes" className="text-xs font-semibold text-[#374785] hover:underline">
              Xem tất cả
            </Link>
          </div>

          <div className="space-y-3">
            {classes.map((cls: any) => (
              <div
                key={cls.id}
                className="border border-slate-200 rounded-lg p-3.5 hover:border-[#374785]/50 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-[#374785]">
                    <span>{cls.sectionCode}</span>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-500 font-medium">Phòng {cls.room}</span>
                  </div>
                  <h4 className="text-sm font-bold text-[#24305E] mt-0.5">{cls.course.name}</h4>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-1">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Thứ {cls.dayOfWeek === 8 ? 'CN' : cls.dayOfWeek}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Tiết {cls.startPeriod}-{cls.endPeriod}
                    </span>
                    <span>Sĩ số: <strong className="text-[#24305E]">{cls._count?.enrollments || 0} SV</strong></span>
                  </div>
                </div>

                <Link
                  to={`/attendance?classId=${cls.id}`}
                  className="px-3.5 py-2 bg-[#374785] hover:bg-[#24305E] text-white rounded-lg text-xs font-bold transition-colors text-center shrink-0"
                >
                  Điểm danh
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Unresolved Academic Alerts */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F76C6C]" />
              <h3 className="text-sm font-bold text-[#24305E]">
                Cảnh báo Học vụ Chưa xử lý
              </h3>
            </div>
            <Link to="/warnings" className="text-xs font-semibold text-[#374785] hover:underline">
              Xử lý ({warnings.length})
            </Link>
          </div>

          {warnings.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              Hiện tại không có cảnh báo học vụ nào cần xử lý.
            </p>
          ) : (
            <div className="space-y-3">
              {warnings.slice(0, 5).map((w: any) => (
                <div
                  key={w.id}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#24305E] truncate">
                      {w.student.studentCode} — {w.student.fullName}
                    </span>
                    <StatusBadge status={w.warningLevel} size="sm" />
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500">
                    <span>Lớp: <strong className="text-[#374785]">{w.classSection.sectionCode}</strong></span>
                    <span>Vắng: <strong className="text-[#F76C6C]">{w.absentCount}/{w.totalSessions}</strong></span>
                    <span>Mốc: <strong className="text-[#24305E]">Tuần {w.weekNumber}</strong></span>
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2">{w.reason}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
