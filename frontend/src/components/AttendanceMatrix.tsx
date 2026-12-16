import React, { useState, useEffect, useRef, useMemo } from 'react';
import api from '../api/client';
import { attendanceNote } from '../attendance';
import { InlineSpinner } from './LoadingSpinner';
import { AttendanceStatus } from '../types';
import {
  Search,
  CheckCircle2,
  X,
  Save,
  Info,
  AlertTriangle,
} from 'lucide-react';

interface AttendanceMatrixProps {
  classDetail: any;
  onRecordUpdated?: () => void;
}

interface CellSelection {
  student: any;
  weekNumber: number;
  session: any;
  status: AttendanceStatus | 'NOT_RECORDED';
  note: string;
  markedAt: string | null;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; short: string; label: string }> = {
  PRESENT: {
    bg: 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200',
    text: 'text-[#15803D]',
    short: '✓',
    label: 'Có mặt',
  },
  LATE: {
    bg: 'bg-amber-50 hover:bg-amber-100 border-amber-200',
    text: 'text-[#D97706]',
    short: 'T',
    label: 'Đi trễ',
  },
  EXCUSED_ABSENCE: {
    bg: 'bg-sky-50 hover:bg-sky-100 border-sky-200',
    text: 'text-[#2563EB]',
    short: 'P',
    label: 'Vắng có phép',
  },
  UNEXCUSED_ABSENCE: {
    bg: 'bg-rose-50 hover:bg-rose-100 border-rose-200',
    text: 'text-[#DC2626]',
    short: 'V',
    label: 'Vắng không phép',
  },
  NOT_RECORDED: {
    bg: 'bg-slate-50 hover:bg-slate-100 border-slate-200',
    text: 'text-slate-400',
    short: '–',
    label: 'Chưa điểm danh',
  },
};

export const AttendanceMatrix: React.FC<AttendanceMatrixProps> = ({
  classDetail,
  onRecordUpdated,
}) => {
  const [matrixMap, setMatrixMap] = useState<
    Record<string, Record<number, { status: AttendanceStatus; note: string; markedAt: string | null }>>
  >({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AT_RISK' | 'PROHIBITED'>('ALL');
  const [weekRange, setWeekRange] = useState<'ALL' | '1-7' | '8-15'>('ALL');
  const [selectedCell, setSelectedCell] = useState<CellSelection | null>(null);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('PRESENT');
  const [editNote, setEditNote] = useState('');
  const [savingCell, setSavingCell] = useState(false);
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState<string>('');
  const cellRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const sessions = useMemo(() => classDetail?.sessions || [], [classDetail]);
  const enrollments = useMemo(() => classDetail?.enrollments || [], [classDetail]);
  const maxAbsentAllowed = classDetail?.course?.maxAbsentAllowed || 3;

  const visibleWeeks = useMemo(() => {
    const all = Array.from({ length: 15 }, (_, i) => i + 1);
    if (weekRange === '1-7') return all.filter((w) => w <= 7);
    if (weekRange === '8-15') return all.filter((w) => w >= 8);
    return all;
  }, [weekRange]);

  const loadMatrixData = async () => {
    if (!classDetail?.id) return;
    setLoading(true);
    try {
      const completedSessions = sessions.filter((s: any) => s.status === 'COMPLETED');
      const responses = await Promise.all(
        completedSessions.map((s: any) =>
          api.get(`/attendance/session/${s.id}`).then((res) => ({
            sessionNumber: s.sessionNumber,
            students: res.data.data?.students || [],
          }))
        )
      );

      const map: Record<
        string,
        Record<number, { status: AttendanceStatus; note: string; markedAt: string | null }>
      > = {};

      for (const resp of responses) {
        for (const item of resp.students) {
          const sid = item.student.id;
          if (!map[sid]) map[sid] = {};
          map[sid][resp.sessionNumber] = {
            status: item.status,
            note: item.note || '',
            markedAt: item.markedAt || null,
          };
        }
      }
      setMatrixMap(map);
    } catch (err) {
      console.error('Lỗi tải ma trận điểm danh:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatrixData();
  }, [classDetail?.id]);

  // Compute student rows with absence counts
  const filteredRows = useMemo(() => {
    return enrollments
      .map((enr: any) => {
        const student = enr.student;
        const weekRecords = matrixMap[student.id] || {};
        let unexcusedCount = 0;
        let lateCount = 0;
        Object.values(weekRecords).forEach((rec) => {
          if (rec.status === 'UNEXCUSED_ABSENCE') unexcusedCount++;
          if (rec.status === 'LATE') lateCount++;
        });
        return {
          student,
          enrollmentStatus: enr.status,
          weekRecords,
          unexcusedCount,
          lateCount,
          isProhibited:
            enr.status === 'PROHIBITED_EXAM' || unexcusedCount >= maxAbsentAllowed,
          isAtRisk: unexcusedCount >= 2 && unexcusedCount < maxAbsentAllowed,
        };
      })
      .filter((row: any) => {
        if (search.trim()) {
          const q = search.toLowerCase();
          const match =
            row.student.studentCode.toLowerCase().includes(q) ||
            row.student.fullName.toLowerCase().includes(q);
          if (!match) return false;
        }
        if (statusFilter === 'PROHIBITED') return row.isProhibited;
        if (statusFilter === 'AT_RISK') return row.isAtRisk || row.isProhibited;
        return true;
      });
  }, [enrollments, matrixMap, search, statusFilter, maxAbsentAllowed]);

  const openCellInspector = (row: any, weekNumber: number) => {
    const session = sessions.find((s: any) => s.sessionNumber === weekNumber);
    const rec = row.weekRecords[weekNumber];
    const currentStatus: AttendanceStatus | 'NOT_RECORDED' =
      session?.status === 'COMPLETED' && rec ? rec.status : 'NOT_RECORDED';

    setSelectedCell({
      student: row.student,
      weekNumber,
      session,
      status: currentStatus,
      note: rec?.note || '',
      markedAt: rec?.markedAt || null,
    });
    setEditStatus(currentStatus === 'NOT_RECORDED' ? 'PRESENT' : currentStatus);
    setEditNote(rec?.note || '');
    setFeedback('');
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    rowIndex: number,
    colIndex: number,
    row: any,
    weekNumber: number
  ) => {
    let nextRow = rowIndex;
    let nextCol = colIndex;

    if (e.key === 'ArrowRight') nextCol = Math.min(visibleWeeks.length - 1, colIndex + 1);
    else if (e.key === 'ArrowLeft') nextCol = Math.max(0, colIndex - 1);
    else if (e.key === 'ArrowDown') nextRow = Math.min(filteredRows.length - 1, rowIndex + 1);
    else if (e.key === 'ArrowUp') nextRow = Math.max(0, rowIndex - 1);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openCellInspector(row, weekNumber);
      return;
    } else {
      return;
    }

    e.preventDefault();
    const targetKey = `${nextRow}-${nextCol}`;
    cellRefs.current[targetKey]?.focus();
  };

  const handleSaveSingleRecord = async () => {
    if (!selectedCell?.session?.id) return;
    setSavingCell(true);
    setFeedback('');
    try {
      const note = attendanceNote(editStatus, editNote);
      const res = await api.post(`/attendance/session/${selectedCell.session.id}/single`, {
        studentId: selectedCell.student.id,
        status: editStatus,
        note,
      });
      setFailed(false);
      setEditNote(note);
      const { id } = selectedCell.student;
      const updated = { status: editStatus, note, markedAt: res.data.data.markedAt };
      setMatrixMap(prev => ({
        ...prev,
        [id]: { ...prev[id], [selectedCell.weekNumber]: updated },
      }));
      setFeedback('Đã cập nhật trạng thái điểm danh thành công!');
      onRecordUpdated?.();
      setSelectedCell((prev) =>
        prev ? { ...prev, ...updated } : null
      );
    } catch (err: any) {
      setFailed(true);
      setFeedback(err.response?.data?.message || 'Lỗi khi cập nhật bản ghi.');
    } finally {
      setSavingCell(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
        <div className="w-8 h-8 border-4 border-[#374785]/20 border-t-[#374785] rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-semibold text-slate-500">
          Đang tổng hợp dữ liệu Ma trận 15 tuần học từ máy chủ...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Matrix Controls & Legend */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm Mã SV hoặc Họ tên..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-[#24305E] focus:outline-none"
          >
            <option value="ALL">Tất cả sinh viên ({enrollments.length})</option>
            <option value="AT_RISK">Sinh viên có nguy cơ / Vắng &ge; 2</option>
            <option value="PROHIBITED">Sinh viên bị cấm thi</option>
          </select>

          <select
            value={weekRange}
            onChange={(e) => setWeekRange(e.target.value as any)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-[#24305E] focus:outline-none"
          >
            <option value="ALL">Toàn khóa (W01 - W15)</option>
            <option value="1-7">Nửa đầu kỳ (W01 - W07)</option>
            <option value="8-15">Nửa cuối kỳ (W08 - W15)</option>
          </select>
        </div>

        {/* Status Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-emerald-50 border border-emerald-200 text-[#15803D] font-bold flex items-center justify-center">✓</span>
            Có mặt
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-amber-50 border border-amber-200 text-[#D97706] font-bold flex items-center justify-center">T</span>
            Đi trễ
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-sky-50 border border-sky-200 text-[#2563EB] font-bold flex items-center justify-center">P</span>
            Có phép
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-rose-50 border border-rose-200 text-[#DC2626] font-bold flex items-center justify-center">V</span>
            Vắng
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-slate-50 border border-slate-200 text-slate-400 font-bold flex items-center justify-center">–</span>
            Chưa ghi
          </span>
        </div>
      </div>

      {/* Spreadsheet Matrix Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto max-h-[560px]">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-[#24305E] text-white">
              <tr>
                <th className="sticky left-0 z-30 bg-[#24305E] py-3 px-4 text-left font-bold min-w-[220px] border-r border-white/10">
                  Sinh viên ({filteredRows.length})
                </th>
                {visibleWeeks.map((w) => (
                  <th
                    key={w}
                    className="py-3 px-1.5 text-center font-bold min-w-[46px] border-r border-white/10 text-[11px]"
                  >
                    W{w.toString().padStart(2, '0')}
                  </th>
                ))}
                <th className="py-3 px-3 text-center font-bold min-w-[76px] bg-[#1c264d]">
                  Vắng
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={visibleWeeks.length + 2} className="py-10 text-center text-slate-400">
                    Không tìm thấy sinh viên phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row: any, rowIndex: number) => (
                  <tr key={row.student.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Sticky Student Identity Column */}
                    <td className="sticky left-0 z-10 bg-white py-2.5 px-4 border-r border-slate-200">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[#24305E] truncate">{row.student.fullName}</div>
                          <div className="text-[10px] text-slate-500">
                            {row.student.studentCode} • {row.student.className}
                          </div>
                        </div>
                        {row.isProhibited && (
                          <span className="px-1.5 py-0.5 bg-[#F76C6C] text-white text-[9px] font-bold rounded shrink-0">
                            CẤM THI
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Week Cells W01..W15 */}
                    {visibleWeeks.map((week, colIndex) => {
                      const session = sessions.find((s: any) => s.sessionNumber === week);
                      const rec = row.weekRecords[week];
                      const cellStatus =
                        session?.status === 'COMPLETED' && rec ? rec.status : 'NOT_RECORDED';
                      const style = STATUS_STYLES[cellStatus];
                      const isSelected =
                        selectedCell?.student.id === row.student.id &&
                        selectedCell?.weekNumber === week;

                      return (
                        <td key={week} className="p-1 text-center border-r border-slate-100">
                          <button
                            ref={(el) => {
                              cellRefs.current[`${rowIndex}-${colIndex}`] = el;
                            }}
                            type="button"
                            onClick={() => openCellInspector(row, week)}
                            onKeyDown={(e) => handleCellKeyDown(e, rowIndex, colIndex, row, week)}
                            title={`${row.student.fullName} • Tuần ${week}: ${style.label}${
                              rec?.note ? ` (${rec.note})` : ''
                            }`}
                            className={`w-9 h-8 rounded border font-bold text-xs transition-all focus:outline-none focus:ring-2 focus:ring-[#374785] ${
                              style.bg
                            } ${style.text} ${isSelected ? 'ring-2 ring-[#24305E]' : ''}`}
                          >
                            {style.short}
                          </button>
                        </td>
                      );
                    })}

                    {/* Absence Summary Column */}
                    <td className="py-2.5 px-3 text-center font-bold bg-slate-50/70">
                      <span
                        className={
                          row.isProhibited
                            ? 'text-[#DC2626]'
                            : row.isAtRisk
                            ? 'text-[#D97706]'
                            : 'text-[#24305E]'
                        }
                      >
                        {row.unexcusedCount}/{maxAbsentAllowed}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>Mẹo: Dùng phím mũi tên (↑ ↓ ← →) để di chuyển ô, nhấn Enter hoặc Space để xem/cập nhật chi tiết.</span>
          <span>Dữ liệu thực tế từ {sessions.filter((s: any) => s.status === 'COMPLETED').length} tuần đã hoàn thành.</span>
        </div>
      </div>

      {/* Record Inspector / Editor Modal */}
      {selectedCell && (
        <div className="fixed inset-0 bg-[#24305E]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#374785]">
                  Chi tiết Điểm danh • Tuần W{selectedCell.weekNumber.toString().padStart(2, '0')}
                </span>
                <h4 className="text-base font-bold text-[#24305E] mt-0.5">
                  {selectedCell.student.fullName} ({selectedCell.student.studentCode})
                </h4>
              </div>
              <button
                type="button"
                disabled={savingCell}
                onClick={() => setSelectedCell(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedCell.session?.status !== 'COMPLETED' ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#374785] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#24305E]">Buổi học chưa diễn ra / chưa điểm danh</p>
                  <p className="mt-1">
                    Tuần {selectedCell.weekNumber} hiện có trạng thái chưa ghi nhận trên hệ thống. Vui lòng sử dụng chế độ <strong>Điểm danh Buổi học (Mode A)</strong> khi buổi học diễn ra.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-xs text-slate-500">
                  Ngày học:{' '}
                  <strong className="text-[#24305E]">
                    {new Date(selectedCell.session.sessionDate).toLocaleDateString('vi-VN')}
                  </strong>
                  {selectedCell.session.topic && (
                    <p className="mt-0.5 text-slate-600">{selectedCell.session.topic}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#24305E] uppercase mb-1.5">
                    Cập nhật trạng thái
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['PRESENT', 'LATE', 'EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE'] as AttendanceStatus[]).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={savingCell}
                          onClick={() => setEditStatus(st)}
                          className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                            editStatus === st
                              ? 'bg-[#374785] text-white border-[#374785]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {STATUS_STYLES[st].label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#24305E] uppercase mb-1.5">
                    Ghi chú / Lý do
                  </label>
                  <input
                    type="text"
                    disabled={savingCell}
                    value={attendanceNote(editStatus, editNote)}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Nhập lý do vắng/trễ..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20"
                  />
                </div>

                {feedback && (
                  <div className={`p-2.5 border rounded-lg text-xs font-semibold flex items-center gap-2 ${failed ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-[#15803D] border-emerald-200'}`}>
                    {failed ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>{feedback}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={savingCell}
                    onClick={() => setSelectedCell(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSingleRecord}
                    disabled={savingCell || (selectedCell.status === editStatus && selectedCell.note === editNote)}
                    aria-busy={savingCell}
                    className="px-4 py-2 bg-[#374785] hover:bg-[#24305E] disabled:opacity-50 text-white text-xs font-bold rounded-lg flex items-center gap-1.5"
                  >
                    {savingCell ? <InlineSpinner /> : <Save className="w-3.5 h-3.5" />}
                    <span>{savingCell ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
