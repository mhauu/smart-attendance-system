import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import {
  GraduationCap,
  Search,
  AlertTriangle,
  ChevronRight,
  X,
  BookOpen,
} from 'lucide-react';

export const StudentListPage: React.FC = () => {
  const [students, setStudents] = useState<any[]>([]);
  const [meta, setMeta] = useState<{ total?: number; page?: number; totalPages?: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [studentDetail, setStudentDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchStudents = async () => {
    setLoading(true);
    try {
      const res = await api.get('/academic/students', {
        params: { search: search || undefined },
      });
      setStudents(res.data.data?.data || []);
      setMeta(res.data.data?.meta || null);
    } catch (err) {
      console.error('Lỗi tải sinh viên:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudents();
  }, [search]);

  const handleViewDetail = async (studentId: string) => {
    setSelectedStudent(studentId);
    setLoadingDetail(true);
    try {
      const res = await api.get(`/academic/students/${studentId}/profile`);
      setStudentDetail(res.data.data);
    } catch (err) {
      console.error('Lỗi tải chi tiết sinh viên:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-academic-navy flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-academic-royal" />
            <span>Danh bạ Sinh viên</span>
            {meta?.total !== undefined && (
              <span className="ml-1 px-2 py-0.5 rounded-md bg-academic-sky/35 text-academic-navy text-[11px] font-bold">
                {meta.total} SV
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Tra cứu hồ sơ học tập, thống kê chuyên cần và lịch sử cảnh báo theo từng sinh viên
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo Mã SV hoặc Họ tên..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-academic-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-academic-royal/20"
          />
        </div>
      </div>

      {/* Student Directory Table */}
      {loading ? (
        <LoadingSpinner message="Đang tải danh sách sinh viên..." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-academic-navy text-white uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-3 px-4 w-12 text-center">STT</th>
                  <th className="py-3 px-4 w-28">Mã SV</th>
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4">Lớp sinh hoạt</th>
                  <th className="py-3 px-4">Chuyên ngành</th>
                  <th className="py-3 px-4 text-center">Môn đang học</th>
                  <th className="py-3 px-4 text-center">Cảnh báo</th>
                  <th className="py-3 px-4 text-center w-24">Hồ sơ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      Không tìm thấy sinh viên nào phù hợp với từ khóa "{search}".
                    </td>
                  </tr>
                ) : (
                  students.map((st, index) => (
                    <tr
                      key={st.id}
                      onClick={() => handleViewDetail(st.id)}
                      className="hover:bg-academic-sky/10 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 text-center font-bold text-slate-400">{index + 1}</td>
                      <td className="py-3 px-4 font-bold text-academic-navy">{st.studentCode}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-academic-navy block">{st.fullName}</span>
                        <span className="text-[10px] text-slate-400 font-normal">{st.email}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">{st.className}</td>
                      <td className="py-3 px-4 text-slate-600">{st.major}</td>
                      <td className="py-3 px-4 text-center font-bold text-academic-royal">
                        {st._count?.enrollments || 0}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {(st._count?.earlyWarnings || 0) > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-academic-coral/15 text-[#DC2626] border border-academic-coral/30 rounded text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3 text-academic-coral" />
                            {st._count.earlyWarnings}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 bg-emerald-50 text-[#15803D] border border-emerald-200 rounded font-bold text-[10px]">
                            Tốt
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleViewDetail(st.id)}
                          className="p-1.5 hover:bg-academic-royal hover:text-white text-academic-royal rounded-lg transition-colors"
                          title="Xem hồ sơ chuyên cần"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Student Detail Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 bg-[#24305E]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-academic-royal">
                  Hồ sơ Chuyên cần Sinh viên
                </span>
                <h3 className="text-base font-bold text-academic-navy flex items-center gap-2 mt-0.5">
                  <GraduationCap className="w-5 h-5 text-academic-royal" />
                  <span>{studentDetail?.student?.fullName || 'Đang tải...'}</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedStudent(null);
                  setStudentDetail(null);
                }}
                className="p-1 text-slate-400 hover:text-academic-navy rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingDetail ? (
              <LoadingSpinner message="Đang tải lịch sử điểm danh..." />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-academic-sky/20 border border-academic-sky/50 p-3.5 rounded-xl text-xs">
                  <div>
                    <span className="text-slate-500 block text-[10px] font-semibold uppercase">Mã sinh viên</span>
                    <strong className="text-academic-navy">{studentDetail?.student?.studentCode}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] font-semibold uppercase">Lớp sinh hoạt</span>
                    <strong className="text-academic-navy">{studentDetail?.student?.className}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] font-semibold uppercase">Chuyên ngành</span>
                    <strong className="text-academic-navy">{studentDetail?.student?.major}</strong>
                  </div>
                </div>

                <h4 className="text-[11px] font-bold text-academic-royal uppercase tracking-wider pt-1 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Tiến độ Điểm danh các Lớp học phần</span>
                </h4>

                <div className="space-y-3">
                  {studentDetail?.courseStats?.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Sinh viên chưa đăng ký lớp học phần nào.
                    </p>
                  ) : (
                    studentDetail?.courseStats?.map((cs: any) => (
                      <div
                        key={cs.classSectionId}
                        className="border border-slate-200 rounded-xl p-4 bg-white space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-bold text-academic-royal">{cs.sectionCode}</span>
                            <h5 className="text-xs font-bold text-academic-navy">{cs.courseName}</h5>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded shrink-0 ${
                              cs.isProhibited
                                ? 'bg-academic-coral text-white'
                                : cs.isAtRisk
                                ? 'bg-academic-soft-yellow text-academic-navy'
                                : 'bg-emerald-100 text-[#15803D]'
                            }`}
                          >
                            {cs.isProhibited
                              ? 'CẤM THI'
                              : cs.isAtRisk
                              ? 'NGUY CƠ CAO'
                              : `${cs.attendanceRate}% Chuyên cần`}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-2 text-center text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                          <div>
                            <span className="text-slate-400 block text-[9px] uppercase font-semibold">Có mặt</span>
                            <strong className="text-[#15803D]">{cs.presentCount}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[9px] uppercase font-semibold">Đi trễ</span>
                            <strong className="text-[#D97706]">{cs.lateCount}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[9px] uppercase font-semibold">Có phép</span>
                            <strong className="text-[#2563EB]">{cs.excusedCount}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[9px] uppercase font-semibold">Vắng KP</span>
                            <strong className={cs.unexcusedCount >= 2 ? 'text-[#DC2626]' : 'text-academic-navy'}>
                              {cs.unexcusedCount} / {cs.maxAbsentAllowed}
                            </strong>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
