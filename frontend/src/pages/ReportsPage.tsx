import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import {
  FileSpreadsheet,
  Download,
  FileText,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';

export const ReportsPage: React.FC = () => {
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const res = await api.get('/academic/classes');
        const list = res.data.data || [];
        setClasses(list);
        if (list.length > 0) setSelectedClassId(list[0].id);
      } catch (err) {
        console.error('Lỗi tải danh sách lớp:', err);
        setStatusMessage({ type: 'error', text: 'Không thể tải danh sách lớp học phần.' });
      } finally {
        setLoadingClasses(false);
      }
    };
    fetchClasses();
  }, []);

  const downloadFile = async (key: string, endpoint: string, filename: string) => {
    setDownloadingKey(key);
    setStatusMessage(null);
    try {
      const res = await api.get(endpoint, { responseType: 'blob' });
      const contentType =
        typeof res.headers['content-type'] === 'string'
          ? res.headers['content-type']
          : 'application/octet-stream';
      const blob = new Blob([res.data], { type: contentType });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setStatusMessage({ type: 'success', text: `Đã xuất báo cáo "${filename}" thành công.` });
    } catch (err: any) {
      console.error('Lỗi tải file:', err);
      setStatusMessage({
        type: 'error',
        text: err.response?.data?.message || 'Có lỗi xảy ra khi kết xuất báo cáo. Vui lòng thử lại.',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  if (loadingClasses) {
    return <LoadingSpinner message="Đang tải trung tâm xuất báo cáo..." />;
  }

  const selectedClass = classes.find((c) => c.id === selectedClassId);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-academic-navy flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-academic-royal" />
            <span>Trung tâm Xuất Báo cáo Học vụ</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Kết xuất danh sách sinh viên cấm thi và sổ ma trận điểm danh 15 tuần chuẩn Microsoft Excel (.xlsx) và CSV (UTF-8 BOM tiếng Việt).
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-academic-soft-yellow/45 border border-academic-soft-yellow text-academic-navy text-xs font-semibold shrink-0">
          <span>3 định dạng hỗ trợ</span>
        </div>
      </div>

      {/* Feedback Notification */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 transition-all ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
              : 'bg-rose-50 border-academic-coral/40 text-[#DC2626]'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Export Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Report 1: Prohibited Exam List */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between hover:border-academic-coral/50 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-11 h-11 bg-academic-coral/15 text-academic-coral rounded-xl flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-md bg-academic-coral/10 text-[#DC2626] text-[10px] font-bold uppercase tracking-wider">
                Hội đồng Đào tạo
              </span>
            </div>

            <h3 className="text-base font-bold text-academic-navy mb-1.5">
              Danh sách Sinh viên Cấm thi Học phần
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              Tổng hợp toàn bộ sinh viên vắng vượt ngưỡng quy định (&ge; 20% tổng số buổi học) và các trường hợp cảnh báo mức đỏ tại các tuần học, kèm lý do chi tiết.
            </p>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={downloadingKey !== null}
              onClick={() =>
                downloadFile('excel', '/reports/prohibited-excel', 'Danh_sach_sinh_vien_cam_thi.xlsx')
              }
              className="w-full py-2.5 px-4 bg-academic-royal hover:bg-academic-navy disabled:opacity-60 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              {downloadingKey === 'excel' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{downloadingKey === 'excel' ? 'Đang tạo file Excel...' : 'Tải file Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              disabled={downloadingKey !== null}
              onClick={() =>
                downloadFile('csv', '/reports/prohibited-csv', 'Danh_sach_sinh_vien_cam_thi.csv')
              }
              className="w-full py-2.5 px-4 bg-slate-50 hover:bg-academic-sky/25 text-academic-navy border border-slate-200 disabled:opacity-60 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2"
            >
              {downloadingKey === 'csv' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4 text-academic-royal" />
              )}
              <span>
                {downloadingKey === 'csv'
                  ? 'Đang tạo file CSV...'
                  : 'Tải file CSV (UTF-8 BOM Tiếng Việt)'}
              </span>
            </button>
          </div>
        </div>

        {/* Report 2: 15-Week Class Attendance Matrix */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between hover:border-academic-royal/40 transition-colors">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-11 h-11 bg-academic-sky/35 text-academic-navy rounded-xl flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-md bg-academic-sky/30 text-academic-navy text-[10px] font-bold uppercase tracking-wider">
                Theo Lớp học phần
              </span>
            </div>

            <h3 className="text-base font-bold text-academic-navy mb-1.5">
              Sổ Ma trận Điểm danh 15 Tuần của Lớp
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              Xuất bảng tổng hợp chuyên cần cả học kỳ gồm 15 cột tương ứng 15 tuần (Có mặt ✓, Đi trễ T, Có phép P, Vắng V), tổng số buổi nghỉ và kết luận điều kiện dự thi.
            </p>

            <div className="mb-5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Chọn Lớp học phần cần kết xuất
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-academic-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-academic-royal/20"
              >
                {classes.length === 0 ? (
                  <option value="">Không có lớp học phần</option>
                ) : (
                  classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.sectionCode} — {c.course.name} (GV: {c.teacher.fullName})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={!selectedClassId || downloadingKey !== null}
              onClick={() =>
                downloadFile(
                  'matrix',
                  `/reports/class-matrix/${selectedClassId}`,
                  `So_diem_danh_${selectedClass?.sectionCode || selectedClassId}.xlsx`
                )
              }
              className="w-full py-2.5 px-4 bg-academic-navy hover:bg-academic-royal disabled:opacity-60 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              {downloadingKey === 'matrix' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-academic-soft-yellow" />
              )}
              <span>
                {downloadingKey === 'matrix'
                  ? 'Đang tạo Sổ điểm danh...'
                  : 'Tải Sổ Điểm danh Lớp (.xlsx)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
