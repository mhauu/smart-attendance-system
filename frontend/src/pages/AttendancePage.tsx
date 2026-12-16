import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/client';
import type { AttendanceStatus } from '../types';
import { attendanceNote, changedRecords, notifyWarningsChanged, type AttendanceRow } from '../attendance';
import { InlineSpinner, LoadingSpinner } from '../components/LoadingSpinner';
import {
  CheckCircle2,
  AlertCircle,
  Save,
  CheckCheck,
  Search,
  LayoutGrid,
  ListChecks,
} from 'lucide-react';

const AttendanceMatrix = React.lazy(() =>
  import('../components/AttendanceMatrix').then((mod) => ({ default: mod.AttendanceMatrix }))
);

export const AttendancePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mode, setMode] = useState<'session' | 'matrix'>('session');
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedClass, setSelectedClass] = useState<any>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [sessionData, setSessionData] = useState<any>(null);
  const [attendanceList, setAttendanceList] = useState<AttendanceRow[]>([]);
  const [saved, setSaved] = useState(new Map<string, AttendanceRow>());
  const [revision, setRevision] = useState(0);
  const pending = useMemo(() => changedRecords(attendanceList, saved), [attendanceList, saved]);
  const [searchStudent, setSearchStudent] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // 1. Tải danh sách lớp học phần
  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const res = await api.get('/academic/classes');
        const list = res.data.data || [];
        setClasses(list);

        const paramClassId = searchParams.get('classId');
        if (paramClassId && list.some((c: any) => c.id === paramClassId)) {
          setSelectedClassId(paramClassId);
        } else if (list.length > 0) {
          setSelectedClassId(list[0].id);
        }
      } catch (err) {
        console.error('Lỗi tải danh sách lớp:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchClasses();
  }, [searchParams]);

  const fetchClassDetail = async (classId: string, signal?: AbortSignal) => {
    try {
      const res = await api.get(`/academic/classes/${classId}`, { signal });
      if (signal?.aborted) return;
      const cls = res.data.data;
      setSelectedClass(cls);

      const sessions = cls.sessions || [];
      if (!sessions.length) setSelectedSessionId('');
      if (sessions.length > 0 && !sessions.some((s: any) => s.id === selectedSessionId)) {
        const defaultSession = sessions.find((s: any) => s.sessionNumber === 10) || sessions[0];
        setSelectedSessionId(defaultSession.id);
      }
    } catch (err) {
      if (!signal?.aborted) console.error('Lỗi tải chi tiết lớp:', err);
    }
  };

  // 2. Khi chọn lớp, tải chi tiết các buổi học
  useEffect(() => {
    if (!selectedClassId) return;
    const controller = new AbortController();
    fetchClassDetail(selectedClassId, controller.signal);
    return () => controller.abort();
  }, [selectedClassId]);

  const loadAttendance = async (sessionId: string, signal?: AbortSignal) => {
    const res = await api.get(`/attendance/session/${sessionId}`, { signal });
    if (signal?.aborted) return;
    const students: AttendanceRow[] = res.data.data.students || [];
    setSessionData(res.data.data.session);
    setAttendanceList(students);
    // Có mặt mặc định chưa được ghi vào DB vẫn cần lưu trong lần đầu.
    setSaved(new Map(students.filter(row => row.markedAt).map(row => [row.student.id, row])));
  };

  useEffect(() => {
    setSessionData(null);
    setAttendanceList([]);
    setSuccessMessage('');
    setErrorMessage('');
    if (!selectedSessionId) return;
    const controller = new AbortController();
    loadAttendance(selectedSessionId, controller.signal).catch(() => {
      if (!controller.signal.aborted) setErrorMessage('Không tải được danh sách điểm danh. Vui lòng thử lại.');
    });
    return () => controller.abort();
  }, [selectedSessionId, revision]);

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    setSuccessMessage('');
    setAttendanceList((prev) =>
      prev.map((item) => (item.student.id === studentId ? { ...item, status } : item))
    );
  };

  const handleNoteChange = (studentId: string, note: string) => {
    setSuccessMessage('');
    setAttendanceList((prev) =>
      prev.map((item) => (item.student.id === studentId ? { ...item, note } : item))
    );
  };

  const handleMarkAllPresent = () => {
    setSuccessMessage('');
    setAttendanceList((prev) => prev.map((item) => ({ ...item, status: 'PRESENT' })));
  };

  const handleSaveAttendance = async () => {
    if (saving || !pending.length || sessionData?.id !== selectedSessionId) return;
    setSaving(true);
    setSuccessMessage('');
    setErrorMessage('');
    try {
      const res = await api.post(`/attendance/session/${selectedSessionId}/batch`, { records: pending });
      setSuccessMessage(res.data.data?.message || 'Đã lưu điểm danh thành công!');
      const normalized = attendanceList.map(row => ({ ...row, note: attendanceNote(row.status, row.note) }));
      setAttendanceList(normalized);
      setSaved(new Map(normalized.map(row => [row.student.id, row])));
      notifyWarningsChanged();
      await Promise.all([
        fetchClassDetail(selectedClassId),
        loadAttendance(selectedSessionId).catch(() =>
          setErrorMessage('Đã lưu, nhưng chưa tải lại được trạng thái dự thi. Vui lòng tải lại trang.')
        ),
      ]);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || 'Có lỗi xảy ra khi lưu điểm danh.');
    } finally {
      setSaving(false);
    }
  };

  const filteredStudents = useMemo(() => {
    return attendanceList.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (searchStudent.trim()) {
        const q = searchStudent.toLowerCase();
        return (
          item.student.studentCode.toLowerCase().includes(q) ||
          item.student.fullName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [attendanceList, statusFilter, searchStudent]);

  if (loading) {
    return <LoadingSpinner message="Đang tải sổ điểm danh..." />;
  }

  const total = attendanceList.length;
  const presentCount = attendanceList.filter((s) => s.status === 'PRESENT').length;
  const lateCount = attendanceList.filter((s) => s.status === 'LATE').length;
  const excusedCount = attendanceList.filter((s) => s.status === 'EXCUSED_ABSENCE').length;
  const absentCount = attendanceList.filter((s) => s.status === 'UNEXCUSED_ABSENCE').length;

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher + Class Selector */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#24305E] flex items-center gap-2">
              <CheckCheck className="w-5 h-5 text-[#374785]" />
              <span>Quản lý Điểm danh Lớp học phần</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chuyển đổi linh hoạt giữa điểm danh từng buổi và theo dõi Ma trận chuyên cần 15 tuần
            </p>
          </div>

          {/* Dual Mode Segmented Switcher */}
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 self-start lg:self-auto">
            <button
              type="button"
              disabled={saving}
              onClick={() => setMode('session')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                mode === 'session'
                  ? 'bg-[#24305E] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#24305E]'
              }`}
            >
              <ListChecks className="w-4 h-4" />
              <span>Điểm danh Buổi học</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setMode('matrix')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                mode === 'matrix'
                  ? 'bg-[#24305E] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#24305E]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Ma trận 15 Tuần</span>
            </button>
          </div>
        </div>

        {/* Class & Week Selectors */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Lớp học phần
            </label>
            <select
              disabled={saving}
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClass(null);
                setSelectedSessionId('');
                setSelectedClassId(e.target.value);
                setSearchParams({ classId: e.target.value });
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-[#24305E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.sectionCode} — {c.course.name} (Phòng {c.room})
                </option>
              ))}
            </select>
          </div>

          {mode === 'session' && (
            <div className="w-full sm:w-64">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Tuần học
              </label>
              <select
                disabled={saving}
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-[#24305E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20"
              >
                {selectedClass?.sessions?.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    Tuần {s.sessionNumber} {s.status === 'COMPLETED' ? '✓ (Đã điểm danh)' : '(Chưa học)'}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* MODE A: SESSION ATTENDANCE */}
      {mode === 'session' ? (
        <>
          {!sessionData && errorMessage && <p role="alert" className="text-rose-600">{errorMessage}</p>}
          {sessionData && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <span className="text-[11px] font-bold text-[#374785] uppercase tracking-wider block">
                    {sessionData.classSection.sectionCode} • Phòng {sessionData.classSection.room}
                  </span>
                  <h3 className="text-base font-bold text-[#24305E] mt-0.5">
                    Tuần học thứ {sessionData.sessionNumber}:{' '}
                    {sessionData.topic || `Nội dung bài học tuần ${sessionData.sessionNumber}`}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ngày học:{' '}
                    {new Date(sessionData.sessionDate).toLocaleDateString('vi-VN', {
                      weekday: 'long',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleMarkAllPresent}
                    className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#15803D] border border-emerald-200 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Tất cả có mặt</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveAttendance}
                    disabled={saving || pending.length === 0}
                    aria-busy={saving}
                    className="px-4 py-2 bg-[#374785] hover:bg-[#24305E] disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5"
                  >
                    {saving ? <InlineSpinner /> : <Save className="w-4 h-4" />}
                    <span>{saving ? 'Đang lưu...' : pending.length ? `Lưu thay đổi (${pending.length})` : 'Đã lưu điểm danh'}</span>
                  </button>
                </div>
              </div>

              {successMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-[#15803D] font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {successMessage}
                  </span>
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-[#DC2626] font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Compact Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Tổng sĩ số</span>
                  <span className="text-lg font-bold text-[#24305E]">{total}</span>
                </div>
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-center">
                  <span className="text-[10px] text-[#15803D] font-bold uppercase block">Có mặt</span>
                  <span className="text-lg font-bold text-[#15803D]">{presentCount}</span>
                </div>
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-center">
                  <span className="text-[10px] text-[#D97706] font-bold uppercase block">Đi trễ</span>
                  <span className="text-lg font-bold text-[#D97706]">{lateCount}</span>
                </div>
                <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-lg text-center">
                  <span className="text-[10px] text-[#2563EB] font-bold uppercase block">Có phép</span>
                  <span className="text-lg font-bold text-[#2563EB]">{excusedCount}</span>
                </div>
                <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-lg text-center">
                  <span className="text-[10px] text-[#DC2626] font-bold uppercase block">Vắng KP</span>
                  <span className="text-lg font-bold text-[#DC2626]">{absentCount}</span>
                </div>
              </div>

              {/* Filter & Search inside Session */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchStudent}
                    onChange={(e) => setSearchStudent(e.target.value)}
                    placeholder="Tìm Mã SV hoặc Họ tên..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-[#24305E] focus:outline-none"
                >
                  <option value="ALL">Lọc theo trạng thái: Tất cả</option>
                  <option value="PRESENT">Có mặt</option>
                  <option value="LATE">Đi trễ</option>
                  <option value="EXCUSED_ABSENCE">Vắng có phép</option>
                  <option value="UNEXCUSED_ABSENCE">Vắng không phép</option>
                </select>
              </div>
            </div>
          )}

          {/* Student Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#24305E] text-white uppercase text-[10px] font-bold">
                  <tr>
                    <th className="py-3 px-4 w-12 text-center">STT</th>
                    <th className="py-3 px-4 w-28">Mã SV</th>
                    <th className="py-3 px-4">Họ và tên</th>
                    <th className="py-3 px-4 w-28">Lớp SH</th>
                    <th className="py-3 px-4 text-center">Trạng thái điểm danh</th>
                    <th className="py-3 px-4 w-60">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Không có sinh viên nào khớp điều kiện tìm kiếm.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((item, index) => {
                      const s = item.student;
                      const status = item.status;

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 text-center font-bold text-slate-400">
                            {index + 1}
                          </td>
                          <td className="py-3 px-4 font-bold text-[#24305E]">{s.studentCode}</td>
                          <td className="py-3 px-4 font-semibold text-[#24305E]">
                            {s.fullName}
                            {item.enrollmentStatus === 'PROHIBITED_EXAM' && (
                              <span className="ml-2 px-1.5 py-0.5 bg-[#F76C6C] text-white text-[9px] font-bold rounded">
                                Đã cấm thi
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{s.className}</td>

                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex rounded-lg p-1 bg-slate-100 gap-1">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleStatusChange(s.id, 'PRESENT')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                                  status === 'PRESENT'
                                    ? 'bg-[#15803D] text-white shadow-sm'
                                    : 'text-slate-600 hover:text-[#24305E]'
                                }`}
                              >
                                Có mặt
                              </button>

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleStatusChange(s.id, 'LATE')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                                  status === 'LATE'
                                    ? 'bg-[#D97706] text-white shadow-sm'
                                    : 'text-slate-600 hover:text-[#24305E]'
                                }`}
                              >
                                Đi trễ
                              </button>

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleStatusChange(s.id, 'EXCUSED_ABSENCE')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                                  status === 'EXCUSED_ABSENCE'
                                    ? 'bg-[#2563EB] text-white shadow-sm'
                                    : 'text-slate-600 hover:text-[#24305E]'
                                }`}
                              >
                                Có phép
                              </button>

                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleStatusChange(s.id, 'UNEXCUSED_ABSENCE')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                                  status === 'UNEXCUSED_ABSENCE'
                                    ? 'bg-[#F76C6C] text-white shadow-sm'
                                    : 'text-slate-600 hover:text-[#24305E]'
                                }`}
                              >
                                Vắng
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <input
                              type="text"
                              disabled={saving}
                              value={attendanceNote(item.status, item.note)}
                              onChange={(e) => handleNoteChange(s.id, e.target.value)}
                              placeholder="Ghi chú lý do..."
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#374785]"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* MODE B: 15-WEEK ATTENDANCE MATRIX */
        <Suspense fallback={<LoadingSpinner message="Đang khởi tạo Ma trận Điểm danh 15 tuần..." />}>
          <AttendanceMatrix
            classDetail={selectedClass}
            onRecordUpdated={() => {
              setRevision(value => value + 1);
              fetchClassDetail(selectedClassId);
              notifyWarningsChanged();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
