import React, { useState, useEffect, useMemo } from 'react';
import api from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuthStore } from '../stores/authStore';
import {
  AlertTriangle,
  FileSpreadsheet,
  Filter,
  Check,
  Search,
  X,
  CheckCircle2,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const WarningsPage: React.FC = () => {
  const { user } = useAuthStore();
  const [warnings, setWarnings] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [resolvedFilter, setResolvedFilter] = useState<string>('false');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarning, setSelectedWarning] = useState<any>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const fetchWarnings = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (levelFilter !== 'ALL') params.warningLevel = levelFilter;
      if (resolvedFilter !== 'ALL') params.isResolved = resolvedFilter;

      const [warningsRes, summaryRes] = await Promise.all([
        api.get('/warnings', { params }),
        api.get('/warnings/summary'),
      ]);
      setWarnings(warningsRes.data.data || []);
      setSummary(summaryRes.data.data || null);
    } catch (err) {
      console.error('Lỗi tải danh sách cảnh báo:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWarnings();
  }, [levelFilter, resolvedFilter]);

  const handleResolve = async (warningId: string) => {
    setResolvingId(warningId);
    try {
      await api.patch(`/warnings/${warningId}/resolve`);
      setWarnings((prev) =>
        prev.map((w) => (w.id === warningId ? { ...w, isResolved: true } : w))
      );
      if (selectedWarning?.id === warningId) {
        setSelectedWarning((prev: any) => (prev ? { ...prev, isResolved: true } : null));
      }
    } catch (err) {
      console.error('Lỗi cập nhật cảnh báo:', err);
    } finally {
      setResolvingId(null);
    }
  };

  const filteredWarnings = useMemo(() => {
    if (!searchQuery.trim()) return warnings;
    const q = searchQuery.toLowerCase();
    return warnings.filter(
      (w) =>
        w.student.studentCode.toLowerCase().includes(q) ||
        w.student.fullName.toLowerCase().includes(q) ||
        w.classSection.sectionCode.toLowerCase().includes(q)
    );
  }, [warnings, searchQuery]);

  const canResolve = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#24305E] flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#F76C6C]" />
            <span>Trung tâm Cảnh báo Học vụ Sớm</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân loại tự động từ máy chủ dựa trên quy chế vắng quá 20% và nghỉ liên tiếp nhiều tuần
          </p>
        </div>

        {canResolve && (
          <Link
            to="/reports"
            className="px-4 py-2 bg-[#374785] hover:bg-[#24305E] text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 self-start sm:self-auto"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Xuất Danh sách Cấm thi</span>
          </Link>
        )}
      </div>

      {/* Warning Distribution Strip */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4 bg-[#F76C6C]/5">
            <span className="text-[10px] font-bold text-[#DC2626] uppercase tracking-wider block">
              Cấm thi
            </span>
            <span className="text-2xl font-extrabold text-[#DC2626] mt-1 block">
              {summary?.red || 0}
            </span>
            <span className="text-[11px] text-slate-500">Vắng &ge; 20% (từ 3 buổi)</span>
          </div>
          <div className="p-4 bg-[#F8E9A1]/25">
            <span className="text-[10px] font-bold text-[#D97706] uppercase tracking-wider block">
              Nguy cơ cao
            </span>
            <span className="text-2xl font-extrabold text-[#D97706] mt-1 block">
              {summary?.orange || 0}
            </span>
            <span className="text-[11px] text-slate-500">Vắng 2 buổi mốc giữa kỳ</span>
          </div>
          <div className="p-4">
            <span className="text-[10px] font-bold text-[#7C3AED] uppercase tracking-wider block">
              Nguy cơ bỏ học
            </span>
            <span className="text-2xl font-extrabold text-[#7C3AED] mt-1 block">
              {summary?.dropRisk || 0}
            </span>
            <span className="text-[11px] text-slate-500">Nghỉ liên tiếp 3 tuần</span>
          </div>
          <div className="p-4">
            <span className="text-[10px] font-bold text-[#374785] uppercase tracking-wider block">
              Nhắc nhở
            </span>
            <span className="text-2xl font-extrabold text-[#24305E] mt-1 block">
              {summary?.yellow || 0}
            </span>
            <span className="text-[11px] text-slate-500">Vắng 1 buổi học</span>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 mr-1" />
          {[
            { key: 'ALL', label: 'Tất cả' },
            { key: 'RED', label: 'Cấm thi' },
            { key: 'ORANGE', label: 'Nguy cơ cao' },
            { key: 'DROP_RISK', label: 'Bỏ học' },
            { key: 'YELLOW', label: 'Nhắc nhở' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setLevelFilter(item.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                levelFilter === item.key
                  ? 'bg-[#24305E] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm SV hoặc mã lớp..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20"
            />
          </div>

          <select
            value={resolvedFilter}
            onChange={(e) => setResolvedFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-[#24305E] focus:outline-none"
          >
            <option value="false">Chưa xử lý ({summary?.total || 0})</option>
            <option value="true">Đã giải quyết</option>
            <option value="ALL">Tất cả trạng thái</option>
          </select>
        </div>
      </div>

      {/* Warnings Table */}
      {loading ? (
        <LoadingSpinner message="Đang tải danh sách cảnh báo..." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#24305E] text-white uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-3 px-4 w-12 text-center">STT</th>
                  <th className="py-3 px-4 w-28">Mã SV</th>
                  <th className="py-3 px-4">Sinh viên</th>
                  <th className="py-3 px-4">Lớp học phần</th>
                  <th className="py-3 px-4 text-center">Số buổi vắng</th>
                  <th className="py-3 px-4 text-center">Tuần phát hiện</th>
                  <th className="py-3 px-4 text-center">Mức độ</th>
                  <th className="py-3 px-4">Lý do kích hoạt</th>
                  <th className="py-3 px-4 text-center w-32">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWarnings.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Không có cảnh báo nào phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredWarnings.map((w, index) => (
                    <tr
                      key={w.id}
                      onClick={() => setSelectedWarning(w)}
                      className="hover:bg-[#A8D0E6]/10 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 text-center font-bold text-slate-400">{index + 1}</td>
                      <td className="py-3 px-4 font-bold text-[#24305E]">{w.student.studentCode}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#24305E] block">{w.student.fullName}</span>
                        <span className="text-[10px] text-slate-400">{w.student.className}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#374785] block">{w.classSection.sectionCode}</span>
                        <span className="text-[10px] text-slate-500">{w.classSection.course.name}</span>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-[#DC2626]">
                        {w.absentCount} / {w.totalSessions}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-[#374785]">Tuần {w.weekNumber}</td>
                      <td className="py-3 px-4 text-center">
                        <StatusBadge status={w.warningLevel} size="sm" />
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-[11px] max-w-xs truncate">
                        {w.reason}
                      </td>
                      <td
                        className="py-3 px-4 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {w.isResolved ? (
                          <span className="text-[#15803D] text-[11px] font-bold inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Đã xử lý
                          </span>
                        ) : canResolve ? (
                          <button
                            type="button"
                            disabled={resolvingId === w.id}
                            onClick={() => handleResolve(w.id)}
                            className="px-2.5 py-1 bg-[#374785] hover:bg-[#24305E] text-white text-[11px] font-semibold rounded-md transition-colors disabled:opacity-50"
                          >
                            {resolvingId === w.id ? 'Đang lưu...' : 'Đã nhắc nhở'}
                          </button>
                        ) : (
                          <span className="text-amber-600 text-[11px] font-semibold">Chờ xử lý</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Panel Modal */}
      {selectedWarning && (
        <div className="fixed inset-0 bg-[#24305E]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#374785]">
                  Chi tiết Cảnh báo Học vụ
                </span>
                <h3 className="text-base font-bold text-[#24305E] mt-0.5">
                  {selectedWarning.student.fullName} ({selectedWarning.student.studentCode})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWarning(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg text-xs border border-slate-100">
              <div>
                <span className="text-slate-400 text-[10px] block">Lớp học phần</span>
                <strong className="text-[#24305E]">{selectedWarning.classSection.sectionCode}</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Môn học</span>
                <strong className="text-[#24305E]">{selectedWarning.classSection.course.name}</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Số buổi đã vắng</span>
                <strong className="text-[#DC2626]">
                  {selectedWarning.absentCount} / {selectedWarning.totalSessions} buổi
                </strong>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Tuần phát hiện</span>
                <strong className="text-[#374785]">Tuần học thứ {selectedWarning.weekNumber}</strong>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold uppercase text-slate-500">Mức độ & Lý do</span>
                <StatusBadge status={selectedWarning.warningLevel} size="sm" />
              </div>
              <p className="text-xs text-slate-700 leading-relaxed bg-[#F8E9A1]/30 border border-[#F8E9A1] p-3 rounded-lg">
                {selectedWarning.reason}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedWarning(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Đóng
              </button>
              {!selectedWarning.isResolved && canResolve && (
                <button
                  type="button"
                  onClick={() => handleResolve(selectedWarning.id)}
                  className="px-4 py-2 bg-[#374785] hover:bg-[#24305E] text-white text-xs font-bold rounded-lg flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đánh dấu Đã xử lý</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
