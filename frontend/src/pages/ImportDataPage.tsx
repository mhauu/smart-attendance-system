import React, { useState } from 'react';
import api from '../api/client';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Play,
  Users,
  BookOpen,
} from 'lucide-react';

export const ImportDataPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [importResult, setImportResult] = useState<any>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get('/import/template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mau-import-lop-va-sinhvien.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Không thể tải file Excel mẫu.');
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setPreview(null);
    setImportResult(null);
    setErrorMsg('');
    setLoadingPreview(true);

    try {
      const formData = new FormData();
      formData.append('file', selected);
      const res = await api.post('/import/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreview(res.data.data);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Không thể đọc file Excel.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!file) return;
    setExecuting(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/import/execute', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImportResult(res.data.data);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Import dữ liệu thất bại.');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Template Download */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-bold text-[#24305E] text-base flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#374785]" />
            Import Dữ liệu Đào tạo từ Excel (2 Sheet)
          </h3>
          <p className="text-xs text-slate-600 max-w-2xl">
            <strong>Sheet 1:</strong> Nhóm lớp & Giảng viên phụ trách (tự động tạo môn học, tài khoản GV và 15 buổi học).{' '}
            <strong>Sheet 2:</strong> Sinh viên & Mã môn học đăng ký (tự động tạo tài khoản SV và xếp vào lớp học phần tương ứng).
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F8E9A1] hover:bg-[#f3dd7a] text-[#24305E] text-xs font-bold rounded-lg transition-colors shrink-0"
        >
          <Download className="w-4 h-4" />
          Tải file Excel mẫu (.xlsx)
        </button>
      </div>

      {/* Upload Box */}
      <div className="bg-white rounded-xl border border-dashed border-[#374785]/40 p-8 text-center space-y-3">
        <Upload className="w-10 h-10 text-[#374785] mx-auto" />
        <div>
          <p className="text-sm font-bold text-[#24305E]">
            {file ? `Đã chọn: ${file.name}` : 'Chọn file Excel (.xlsx / .xls) gồm 2 Sheet'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Hệ thống sẽ kiểm tra lỗi và hiển thị xem trước trước khi ghi vào cơ sở dữ liệu
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#374785] hover:bg-[#24305E] text-white text-xs font-bold rounded-lg cursor-pointer transition-colors">
          <Upload className="w-4 h-4" />
          <span>{loadingPreview ? 'Đang phân tích file...' : 'Chọn file Excel'}</span>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFileSelected}
            className="hidden"
          />
        </label>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {/* IMPORT RESULT */}
      {importResult && (
        <div className="bg-emerald-50 border-2 border-emerald-400 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            <span>Import thành công vào {importResult.semester?.name}!</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
            {[
              { label: 'Môn học', val: importResult.stats.upsertedCourses },
              { label: 'Nhóm lớp', val: importResult.stats.upsertedClassSections },
              { label: 'Buổi học tạo mới', val: importResult.stats.createdSessions },
              { label: 'Tài khoản GV mới', val: importResult.stats.createdTeacherAccounts },
              { label: 'Tài khoản SV mới', val: importResult.stats.createdStudentAccounts },
              { label: 'Lượt ghi danh SV', val: importResult.stats.createdEnrollments },
            ].map((item) => (
              <div key={item.label} className="bg-white rounded-lg p-3 border border-emerald-200">
                <p className="text-xl font-black text-[#24305E]">{item.val}</p>
                <p className="text-[11px] text-slate-500 font-medium">{item.label}</p>
              </div>
            ))}
          </div>

          <div className="text-xs text-emerald-900 bg-white/80 p-3 rounded-lg border border-emerald-200">
            <strong>Mật khẩu mặc định cho tài khoản mới tạo:</strong> Giảng viên:{' '}
            <code className="px-1.5 py-0.5 bg-slate-100 rounded font-bold">
              {importResult.stats.defaultPasswords.teacher}
            </code>{' '}
            • Sinh viên:{' '}
            <code className="px-1.5 py-0.5 bg-slate-100 rounded font-bold">
              {importResult.stats.defaultPasswords.student}
            </code>
          </div>

          {importResult.stats.warnings?.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
              <p className="font-bold">Lưu ý ({importResult.stats.warnings.length}):</p>
              {importResult.stats.warnings.map((w: string, i: number) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PREVIEW TABLES */}
      {preview && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#A8D0E6]/30 text-[#24305E] font-bold rounded-lg">
                <BookOpen className="w-4 h-4" /> Sheet 1 ({preview.sheet1Name}):{' '}
                {preview.summary.validClasses} nhóm lớp hợp lệ
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 font-bold rounded-lg">
                <Users className="w-4 h-4" /> Sheet 2 ({preview.sheet2Name}):{' '}
                {preview.summary.validStudents} sinh viên hợp lệ
              </span>
              {preview.summary.errorCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-700 font-bold rounded-lg">
                  <AlertTriangle className="w-4 h-4" /> {preview.summary.errorCount} dòng lỗi
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={executing}
              onClick={handleExecuteImport}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-lg transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{executing ? 'Đang Import vào DB...' : 'Xác nhận Import dữ liệu'}</span>
            </button>
          </div>

          {preview.errors.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800 space-y-1">
              <p className="font-bold">Các dòng bị bỏ qua do thiếu/sai dữ liệu:</p>
              {preview.errors.map((err: any, i: number) => (
                <p key={i}>
                  • [{err.sheet} - Dòng {err.row}]: {err.message}
                </p>
              ))}
            </div>
          )}

          {/* Sheet 1 Preview */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-[#24305E]">
              Xem trước Sheet 1 — Nhóm lớp & Giảng viên ({preview.classes.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#24305E] text-white">
                  <tr>
                    <th className="px-4 py-2.5">Mã nhóm lớp</th>
                    <th className="px-4 py-2.5">Mã môn</th>
                    <th className="px-4 py-2.5">Tên môn</th>
                    <th className="px-4 py-2.5">Giảng viên</th>
                    <th className="px-4 py-2.5">Email GV</th>
                    <th className="px-4 py-2.5">Lịch & Phòng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.classes.slice(0, 20).map((c: any) => (
                    <tr key={c.rowNumber} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-bold text-[#24305E]">{c.sectionCode}</td>
                      <td className="px-4 py-2">{c.courseCode}</td>
                      <td className="px-4 py-2">{c.courseName}</td>
                      <td className="px-4 py-2">
                        {c.teacherName} ({c.teacherCode})
                      </td>
                      <td className="px-4 py-2 text-slate-500">{c.teacherEmail}</td>
                      <td className="px-4 py-2">
                        Thứ {c.dayOfWeek} (Tiết {c.startPeriod}-{c.endPeriod}) • {c.room}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Sheet 2 Preview */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-[#24305E]">
              Xem trước Sheet 2 — Sinh viên & Mã môn đăng ký ({preview.students.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#24305E] text-white">
                  <tr>
                    <th className="px-4 py-2.5">Mã SV</th>
                    <th className="px-4 py-2.5">Họ và tên</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Lớp SH</th>
                    <th className="px-4 py-2.5">Mã môn đăng ký</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.students.slice(0, 20).map((s: any) => (
                    <tr key={s.rowNumber} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-bold text-[#24305E]">{s.studentCode}</td>
                      <td className="px-4 py-2">{s.fullName}</td>
                      <td className="px-4 py-2 text-slate-500">{s.email}</td>
                      <td className="px-4 py-2">{s.className}</td>
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap gap-1">
                          {s.courseCodes.map((code: string) => (
                            <span
                              key={code}
                              className="px-2 py-0.5 rounded bg-[#A8D0E6]/35 text-[#24305E] font-bold"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
