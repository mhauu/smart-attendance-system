import React, { useEffect, useState } from 'react';
import api from '../api/client';
import { InlineSpinner } from '../components/LoadingSpinner';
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

type ImportJob = {
  id: string;
  fileName: string;
  status: 'queued' | 'reading' | 'ready' | 'running' | 'cancelling' | 'cancelled' | 'completed' | 'failed';
  phase: 'preview' | 'classes' | 'students';
  total: number;
  processed: number;
  batches: number;
  error?: string;
  semester?: { name: string };
  stats?: {
    createdTeacherAccounts: number; createdStudentAccounts: number;
    createdEnrollments: number; createdSessions: number;
    upsertedCourses: number; upsertedClassSections: number;
    warningCount: number; skippedRows: number; warnings: string[];
    defaultPasswords: { teacher: string; student: string };
  };
  preview?: {
    sheet1Name: string; sheet2Name: string;
    summary: { validClasses: number; validStudents: number; errorCount: number };
    classes: any[]; students: any[];
    errors: { sheet: string; row: number; message: string }[];
  };
};

const number = (value: number) => value.toLocaleString('vi-VN');
const active = (job: ImportJob) => ['queued', 'reading', 'running', 'cancelling'].includes(job.status);

export const ImportDataPage: React.FC = () => {
  const [job, setJob] = useState<ImportJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<'upload' | 'execute' | 'cancel' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [offline, setOffline] = useState(false);
  const busy = !!job && active(job);
  const loadingPreview = action === 'upload' || (busy && job?.phase === 'preview');
  const preview = job?.status === 'ready' && action !== 'upload' ? job.preview : undefined;
  const executing = action === 'execute';
  const progress = job?.total ? Math.floor(100 * job.processed / job.total) : 0;
  const errorCount = (job?.preview?.summary.errorCount ?? 0) + (job?.stats?.skippedRows ?? 0);

  // Khi mở lại trang, lấy tác vụ gần nhất của chính quản trị viên đang đăng nhập.
  useEffect(() => {
    if (action || (!loading && !busy)) return;
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      try {
        const res = await api.get('/import/current', { signal: controller.signal });
        if (controller.signal.aborted) return;
        const current: ImportJob | null = res.data.data;
        setOffline(false);
        if (!current && busy) setErrorMsg('Không tìm thấy tác vụ. Hãy kiểm tra các lô đã lưu trước khi nhập lại.');
        setJob(current);
        setLoading(false);
        if (current && active(current)) timer = window.setTimeout(poll, 1500);
      } catch {
        if (controller.signal.aborted) return;
        setOffline(true);
        timer = window.setTimeout(poll, 4000);
      }
    }
    poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [action, busy, loading]);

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

  const submit = async (kind: 'upload' | 'execute' | 'cancel', file?: File) => {
    if (action || loading || (busy && kind !== 'cancel')) return;
    setAction(kind);
    setErrorMsg('');
    try {
      let res;
      if (file) {
        const formData = new FormData();
        formData.append('file', file);
        res = await api.post('/import/preview', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else if (kind === 'cancel') {
        res = await api.post(`/import/${job?.id}/cancel`);
      } else {
        res = await api.post('/import/execute', { jobId: job?.id });
      }
      setJob(res.data.data);
      setOffline(false);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Chưa xác nhận được yêu cầu. Đang kiểm tra lại tác vụ.');
      setLoading(true);
    } finally {
      setAction(null);
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const limit = file.name.toLowerCase().endsWith('.xls') ? 5 : 50;
    if (file.size > limit * 1024 * 1024) {
      setErrorMsg(`File vượt quá ${limit} MB. Hãy chia nhỏ hoặc lưu dưới dạng .xlsx.`);
      return;
    }
    void submit('upload', file);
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
            <strong>Sheet 1:</strong> Phân công giảng viên, tạo môn học và 15 buổi học cho mỗi lớp mới.{' '}
            <strong>Sheet 2:</strong> Xếp sinh viên vào lớp theo mã môn đăng ký.
          </p>
          <p className="text-xs text-slate-600 max-w-2xl">
            Hệ thống tự tạo tài khoản còn thiếu cho giảng viên và sinh viên, kể cả khi đã có hồ sơ.
            Tài khoản đã có giữ nguyên mật khẩu.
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
            {loading ? 'Đang kiểm tra tác vụ...' : action === 'upload' ? 'Đang tải file lên...' : job?.fileName || 'Chọn file Excel gồm 2 sheet'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Tối đa 50 MB cho .xlsx và 5 MB cho .xls. Chỉ ghi dữ liệu sau khi bạn xác nhận.
          </p>
        </div>
        <label aria-busy={loadingPreview} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#374785] hover:bg-[#24305E] text-white text-xs font-bold rounded-lg cursor-pointer has-[:disabled]:cursor-wait has-[:disabled]:opacity-70 transition-colors">
          {loadingPreview ? <InlineSpinner /> : <Upload className="w-4 h-4" />}
          <span>{loadingPreview ? 'Đang phân tích file...' : 'Chọn file Excel'}</span>
          <input
            type="file"
            accept=".xlsx,.xls"
            disabled={loading || busy || !!action}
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

      {offline && (
        <p role="status" className="text-sm text-amber-800">Mất kết nối. Đang thử lấy lại tiến trình…</p>
      )}
      {job?.error && (
        <p role="alert" className="p-4 rounded-xl bg-rose-50 text-rose-800 text-sm">{job.error}</p>
      )}
      {job && action !== 'upload' && (busy || job.phase !== 'preview') && (
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-3 text-sm font-bold text-[#24305E]" role="status">
            <div className="inline-flex items-center gap-2">
              {busy && <InlineSpinner />}
              {job.status === 'queued' ? 'Đang chờ xử lý' :
                job.status === 'reading' ? 'Đang kiểm tra file Excel' :
                job.status === 'cancelling' ? 'Đang dừng sau lô hiện tại' :
                job.status === 'cancelled' ? 'Đã dừng import' :
                job.status === 'failed' ? 'Import bị gián đoạn' :
                job.status === 'completed' ? 'Đã hoàn tất import' :
                job.phase === 'classes' ? 'Đang nhập lớp và giảng viên' : 'Đang nhập sinh viên và ghi danh'}
            </div>
            <span className="tabular-nums">
              {job.phase === 'preview' ? `Đã đọc ${number(job.processed)} dòng` :
                `${number(job.processed)} / ${number(job.total)} dòng đã xử lý · ${progress}%`}
            </span>
          </div>
          {job.phase !== 'preview' && (
            <>
              <div role="progressbar" aria-label="Số dòng đã xử lý" aria-valuemin={0}
                aria-valuemax={job.total} aria-valuenow={job.processed}
                className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-500 ${
                  job.status === 'completed' ? 'bg-emerald-600' : 'bg-[#374785]'
                }`} style={{ width: `${progress}%` }} />
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 tabular-nums">
                <span>Đã lưu {number(job.batches)} lô</span>
                <span>Bỏ qua {number(errorCount)} dòng</span>
                <span>Tạo {number(job.stats?.createdTeacherAccounts ?? 0)} tài khoản GV và {number(job.stats?.createdStudentAccounts ?? 0)} tài khoản SV</span>
                <span>{number(job.stats?.createdEnrollments ?? 0)} lượt ghi danh</span>
              </div>
            </>
          )}
          {busy && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <span>Bạn có thể rời trang và quay lại để xem tiến trình.</span>
              {job.phase !== 'preview' && job.status !== 'cancelling' && (
                <button type="button" disabled={!!action} onClick={() => {
                  if (window.confirm('Dừng sau lô đang xử lý? Các lô đã lưu sẽ được giữ lại.')) void submit('cancel');
                }} className="font-semibold text-rose-700 border border-rose-200 px-3 py-1.5 rounded-lg hover:bg-rose-50">
                  Dừng import
                </button>
              )}
            </div>
          )}
          {job.status === 'cancelled' && <p className="text-xs text-slate-600">Các lô đã lưu vẫn được giữ lại.</p>}
        </section>
      )}

      {/* IMPORT RESULT */}
      {job?.stats && !busy && action !== 'upload' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
            {job.status === 'completed' && <CheckCircle2 className="w-6 h-6 text-emerald-600" />}
            <span>Kết quả các lô đã lưu {job.semester?.name}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
            {[
              { label: 'Môn học', val: job.stats.upsertedCourses },
              { label: 'Nhóm lớp', val: job.stats.upsertedClassSections },
              { label: 'Buổi học tạo mới', val: job.stats.createdSessions },
              { label: 'Tài khoản GV mới', val: job.stats.createdTeacherAccounts },
              { label: 'Tài khoản SV mới', val: job.stats.createdStudentAccounts },
              { label: 'Lượt ghi danh SV', val: job.stats.createdEnrollments },
            ].map((item) => (
              <div key={item.label} className="bg-white rounded-lg p-3 border border-emerald-200">
                <p className="text-xl font-black text-[#24305E]">{number(item.val)}</p>
                <p className="text-[11px] text-slate-500 font-medium">{item.label}</p>
              </div>
            ))}
          </div>

          <div className="text-xs text-emerald-900 bg-white/80 p-3 rounded-lg border border-emerald-200">
            <strong>Mật khẩu mặc định cho tài khoản mới tạo:</strong> Giảng viên:{' '}
            <code className="px-1.5 py-0.5 bg-slate-100 rounded font-bold">
              {job.stats.defaultPasswords.teacher}
            </code>{' '}
            • Sinh viên:{' '}
            <code className="px-1.5 py-0.5 bg-slate-100 rounded font-bold">
              {job.stats.defaultPasswords.student}
            </code>
          </div>

          {!!job.preview?.errors?.length && (
            <details className="text-xs text-rose-800 space-y-1">
              <summary className="cursor-pointer font-bold">
                Dòng lỗi khi đọc file ({job.preview.summary.errorCount}, hiển thị tối đa 100)
              </summary>
              {job.preview.errors.map(err => (
                <p key={`${err.sheet}-${err.row}`}>{err.sheet} · Dòng {err.row} — {err.message}</p>
              ))}
            </details>
          )}
          {job.stats.warnings?.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
              <p className="font-bold">Lưu ý ({job.stats.warningCount}, hiển thị tối đa 100)</p>
              {job.stats.warnings.map((w: string, i: number) => (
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
              disabled={!!action || loading || !preview.summary.validClasses && !preview.summary.validStudents}
              aria-busy={executing}
              onClick={() => void submit('execute')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:cursor-wait text-white text-xs font-bold rounded-lg transition-colors"
            >
              {executing ? <InlineSpinner /> : <Play className="w-4 h-4" />}
              <span>{executing ? 'Đang gửi yêu cầu...' : 'Xác nhận Import dữ liệu'}</span>
            </button>
          </div>

          {preview.errors.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800 space-y-1">
              <p className="font-bold">Dòng lỗi sẽ bị bỏ qua (hiển thị tối đa 100)</p>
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
              Xem trước Sheet 1 — Nhóm lớp & Giảng viên ({preview.classes.length}/{preview.summary.validClasses})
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
                  {preview.classes.map((c: any) => (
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
              Xem trước Sheet 2 — Sinh viên & Mã môn đăng ký ({preview.students.length}/{preview.summary.validStudents})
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
                  {preview.students.map((s: any) => (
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
