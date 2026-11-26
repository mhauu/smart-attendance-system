import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  BarChart3,
  TrendingDown,
  AlertOctagon,
  Clock,
  Calendar,
  Lightbulb,
} from 'lucide-react';

export const AnalyticsPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [timeSlots, setTimeSlots] = useState<any>(null);

  useEffect(() => {
    const fetchAnalytics = async () => {
      setLoading(true);
      try {
        const [coursesRes, classesRes, trendsRes, slotsRes] = await Promise.all([
          api.get('/analytics/problematic-courses'),
          api.get('/analytics/problematic-teachers-classes'),
          api.get('/analytics/trends'),
          api.get('/analytics/time-slots'),
        ]);
        setCourses(coursesRes.data.data || []);
        setClasses(classesRes.data.data || []);
        setTrends(trendsRes.data.data || []);
        setTimeSlots(slotsRes.data.data || null);
      } catch (err) {
        console.error('Lỗi tải phân tích học vụ:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, []);

  if (loading) {
    return <LoadingSpinner message="Đang tổng hợp dữ liệu phân tích học vụ..." />;
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold text-academic-navy flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-academic-royal" />
          <span>Phân tích Học vụ & Phát hiện Bất thường</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Tổng hợp trực tiếp từ dữ liệu điểm danh thực tế: Môn học có vấn đề, Giảng viên/Lớp học bất thường, Xu thế tuần học và Tác động của ca học.
        </p>
      </div>

      {/* A. PROBLEMATIC COURSES */}
      <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
          <div className="p-2 bg-academic-coral/15 text-academic-coral rounded-lg">
            <TrendingDown className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-academic-navy">
              1. Phân tích: Môn học có vấn đề (Problematic Courses)
            </h3>
            <p className="text-xs text-slate-500">
              So sánh tỷ lệ vắng, tỷ lệ đi trễ và số sinh viên bị cấm thi giữa các môn học
            </p>
          </div>
        </div>

        {courses.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">Chưa có dữ liệu môn học để phân tích.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
            <div>
              <h4 className="text-[11px] font-bold text-academic-royal uppercase tracking-wider mb-3">
                So sánh Tỷ lệ Vắng &amp; Đi trễ theo Môn học (%)
              </h4>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={courses} margin={{ top: 10, right: 10, left: -15, bottom: 15 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#24305E' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit="%" domain={[0, 25]} />
                    <Tooltip
                      formatter={(value: any, name: any) => [`${value}%`, name]}
                      contentStyle={{ borderRadius: 8, fontSize: 12, borderColor: '#E2E8F0' }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                    <Bar dataKey="absentRate" fill="#F76C6C" radius={[4, 4, 0, 0]} name="Tỷ lệ vắng" />
                    <Bar dataKey="lateRate" fill="#374785" radius={[4, 4, 0, 0]} name="Tỷ lệ đi trễ" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-3">
              {courses.map((c) => (
                <div
                  key={c.courseId}
                  className={`p-4 rounded-xl border ${
                    c.status === 'CẢNH BÁO CAO'
                      ? 'bg-academic-coral/5 border-academic-coral/40'
                      : c.status === 'CẦN CHÚ Ý'
                      ? 'bg-academic-soft-yellow/30 border-academic-soft-yellow'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-academic-navy text-xs">
                      {c.code} — {c.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        c.status === 'CẢNH BÁO CAO'
                          ? 'bg-academic-coral text-white'
                          : c.status === 'CẦN CHÚ Ý'
                          ? 'bg-academic-soft-yellow text-academic-navy'
                          : 'bg-emerald-100 text-[#15803D]'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 mb-2">
                    <span>
                      Tỷ lệ vắng: <strong className="text-[#DC2626]">{c.absentRate}%</strong>
                    </span>
                    <span>
                      Đi trễ: <strong className="text-academic-royal">{c.lateRate}%</strong>
                    </span>
                    <span>
                      Cấm thi: <strong className="text-[#DC2626]">{c.totalProhibited} SV</strong>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed flex items-start gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-academic-royal shrink-0 mt-0.5" />
                    <span>
                      <strong>Kiến nghị:</strong> {c.recommendation}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* B. TEACHER & CLASS ANALYSIS */}
      <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
          <div className="p-2 bg-academic-soft-yellow/60 text-academic-navy rounded-lg">
            <AlertOctagon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-academic-navy">
              2. Phân tích: Giảng viên &amp; Lớp học phần (Midterm Drop-off)
            </h3>
            <p className="text-xs text-slate-500">
              Phát hiện lớp có tỷ lệ vắng đột biến từ giữa kỳ trở đi hoặc nhiều sinh viên chạm ngưỡng cấm thi
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-academic-navy text-white uppercase text-[10px] font-bold">
              <tr>
                <th className="py-3 px-3">Lớp học phần</th>
                <th className="py-3 px-3">Môn học</th>
                <th className="py-3 px-3">Giảng viên</th>
                <th className="py-3 px-3 text-center">Chuyên cần</th>
                <th className="py-3 px-3 text-center">Tỷ lệ vắng</th>
                <th className="py-3 px-3 text-center">Cấm thi</th>
                <th className="py-3 px-3">Chẩn đoán từ hệ thống</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classes.map((cls) => (
                <tr key={cls.classSectionId} className="hover:bg-slate-50">
                  <td className="py-3 px-3 font-bold text-academic-navy">{cls.sectionCode}</td>
                  <td className="py-3 px-3 text-slate-700 font-semibold">{cls.courseName}</td>
                  <td className="py-3 px-3 text-slate-600">{cls.teacherName}</td>
                  <td className="py-3 px-3 text-center font-bold text-[#15803D]">{cls.attendanceRate}%</td>
                  <td className="py-3 px-3 text-center font-bold text-[#DC2626]">{cls.absentRate}%</td>
                  <td className="py-3 px-3 text-center font-bold text-[#DC2626]">{cls.prohibitedCount}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[11px] font-medium block leading-snug ${
                        cls.issueLevel === 'HIGH'
                          ? 'text-[#DC2626] font-bold'
                          : cls.issueLevel === 'WARNING'
                          ? 'text-[#D97706] font-semibold'
                          : 'text-slate-600'
                      }`}
                    >
                      {cls.diagnosis}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* C & D. WEEKLY TRENDS & TIME SLOTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-academic-royal" />
            <div>
              <h3 className="text-sm font-bold text-academic-navy">
                3. Xu thế Chuyên cần qua các Tuần học
              </h3>
              <p className="text-[11px] text-slate-500">Diễn biến tỷ lệ có mặt và vắng theo tiến trình tuần</p>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends} margin={{ top: 10, right: 10, left: -15, bottom: 15 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="week" tick={{ fontSize: 10, fill: '#24305E' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit="%" domain={[0, 100]} />
                <Tooltip
                  formatter={(value: any, name: any) => [`${value}%`, name]}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Line
                  type="monotone"
                  dataKey="attendanceRate"
                  stroke="#374785"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#374785' }}
                  name="Tỷ lệ chuyên cần"
                />
                <Line
                  type="monotone"
                  dataKey="absentRate"
                  stroke="#F76C6C"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#F76C6C' }}
                  name="Tỷ lệ vắng"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-academic-royal" />
            <div>
              <h3 className="text-sm font-bold text-academic-navy">
                4. Tác động của Ca học đến Chuyên cần
              </h3>
              <p className="text-[11px] text-slate-500">So sánh ca sáng sớm, giữa trưa và chiều muộn</p>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timeSlots?.slots || []} margin={{ top: 10, right: 10, left: -15, bottom: 15 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="slot" tick={{ fontSize: 10, fill: '#24305E' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                <Tooltip formatter={(value: any) => [`${value}%`]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Bar dataKey="absentRate" fill="#F76C6C" radius={[4, 4, 0, 0]} name="Tỷ lệ vắng (%)" />
                <Bar dataKey="lateRate" fill="#A8D0E6" radius={[4, 4, 0, 0]} name="Tỷ lệ đi trễ (%)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
};
