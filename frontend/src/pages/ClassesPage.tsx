import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuthStore } from '../stores/authStore';
import { BookOpen, Calendar, Clock, GraduationCap, ArrowRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';

export const ClassesPage: React.FC = () => {
  const { user } = useAuthStore();
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const res = await api.get('/academic/classes');
        setClasses(res.data.data || []);
      } catch (err) {
        console.error('Lỗi tải danh sách lớp:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchClasses();
  }, []);

  if (loading) return <LoadingSpinner message="Đang tải danh sách lớp học phần..." />;

  const canTakeAttendance = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-academic-navy flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-academic-royal" />
            <span>Quản lý Lớp học phần</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Danh sách lớp học phần, thời khóa biểu, phòng học và điều hướng nhanh đến sổ điểm danh 15 tuần
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-academic-sky/30 border border-academic-sky text-academic-navy text-xs font-bold shrink-0">
          <span>Tổng cộng: {classes.length} lớp học phần</span>
        </div>
      </div>

      {/* Course Section Cards */}
      {classes.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-xs text-slate-400">
          Chưa có lớp học phần nào được phân công trong học kỳ hiện tại.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {classes.map((cls) => (
            <div
              key={cls.id}
              className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:shadow-md hover:border-academic-royal/40 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-academic-navy text-academic-soft-yellow text-[11px] font-bold tracking-wide">
                    {cls.sectionCode}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-academic-coral" />
                    Phòng {cls.room}
                  </span>
                </div>

                <h3 className="text-base font-bold text-academic-navy leading-snug mb-1">
                  {cls.course.name}
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Giảng viên: <strong className="text-academic-royal">{cls.teacher?.fullName}</strong>
                </p>

                <div className="space-y-2 text-xs text-slate-600 mb-5 bg-slate-50 border border-slate-100 p-3.5 rounded-lg">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-academic-royal" /> Lịch học
                    </span>
                    <strong className="text-academic-navy">
                      {cls.dayOfWeek === 8 ? 'Chủ Nhật' : `Thứ ${cls.dayOfWeek}`}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-academic-royal" /> Ca học
                    </span>
                    <strong className="text-academic-navy">
                      Tiết {cls.startPeriod} - {cls.endPeriod}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5 text-academic-royal" /> Sĩ số sinh viên
                    </span>
                    <strong className="text-academic-royal">
                      {cls._count?.enrollments || 0} sinh viên
                    </strong>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100">
                {canTakeAttendance ? (
                  <Link
                    to={`/attendance?classId=${cls.id}`}
                    className="w-full py-2.5 px-4 bg-academic-royal hover:bg-academic-navy text-white rounded-lg text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-1.5"
                  >
                    <span>Mở sổ điểm danh</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <Link
                    to="/warnings"
                    className="w-full py-2.5 px-4 bg-slate-100 hover:bg-academic-sky/30 text-academic-navy rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <span>Xem cảnh báo học vụ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
