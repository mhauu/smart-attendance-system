import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useAuthStore } from '../stores/authStore';
import { LoadingSpinner } from '../components/LoadingSpinner';
import {
  CalendarClock,
  UserCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  X,
} from 'lucide-react';

export const ScheduleChangesPage: React.FC = () => {
  const { user } = useAuthStore();
  const isTeacher = user?.role === 'TEACHER';
  const isAdmin = user?.role === 'ADMIN';

  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);

  // Form state (TEACHER)
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [changeType, setChangeType] = useState<'RESCHEDULE' | 'SUBSTITUTE'>('RESCHEDULE');
  const [reason, setReason] = useState('');
  const [proposedDate, setProposedDate] = useState('');
  const [proposedRoom, setProposedRoom] = useState('');
  const [proposedStartPeriod, setProposedStartPeriod] = useState(1);
  const [proposedEndPeriod, setProposedEndPeriod] = useState(3);
  const [substituteTeacherId, setSubstituteTeacherId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Admin review state
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchRequests = async () => {
    try {
      const res = await api.get('/schedule-changes');
      setRequests(res.data.data || []);
    } catch (err) {
      console.error('Lỗi tải danh sách đổi lịch:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  useEffect(() => {
    if (!isTeacher) return;
    Promise.all([api.get('/academic/classes'), api.get('/academic/teachers')])
      .then(([clsRes, teacherRes]) => {
        const clsList = clsRes.data.data || [];
        setClasses(clsList);
        if (clsList.length > 0) setSelectedClassId(clsList[0].id);

        const teacherList = (teacherRes.data.data || []).filter(
          (t: any) => t.id !== user?.teacherId
        );
        setTeachers(teacherList);
        if (teacherList.length > 0) setSubstituteTeacherId(teacherList[0].id);
      })
      .catch(console.error);
  }, [isTeacher, user?.teacherId]);

  useEffect(() => {
    if (!isTeacher || !selectedClassId) return;
    api
      .get(`/academic/classes/${selectedClassId}`)
      .then((res) => {
        const cls = res.data.data;
        const validSessions = (cls?.sessions || []).filter((s: any) => s.status !== 'CANCELLED');
        setSessions(validSessions);
        setSelectedSessionId(validSessions[0]?.id || '');
        setProposedRoom(cls?.room || '');
      })
      .catch(console.error);
  }, [isTeacher, selectedClassId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      const payload: any = {
        classSectionId: selectedClassId,
        sessionId: selectedSessionId,
        changeType,
        reason: reason.trim(),
      };
      if (changeType === 'RESCHEDULE') {
        payload.proposedDate = proposedDate;
        payload.proposedRoom = proposedRoom;
        payload.proposedStartPeriod = Number(proposedStartPeriod);
        payload.proposedEndPeriod = Number(proposedEndPeriod);
      } else {
        payload.substituteTeacherId = substituteTeacherId;
      }

      const res = await api.post('/schedule-changes', payload);
      setMessage({ type: 'success', text: res.data.message });
      setReason('');
      setProposedDate('');
      await fetchRequests();
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Không thể gửi đơn thay đổi lịch dạy.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    setReviewingId(id);
    setMessage(null);
    try {
      const res = await api.patch(`/schedule-changes/${id}/review`, {
        status,
        adminNote: adminNotes[id]?.trim() || undefined,
      });
      setMessage({ type: 'success', text: res.data.message });
      await fetchRequests();
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Không thể xử lý đơn thay đổi lịch.',
      });
    } finally {
      setReviewingId(null);
    }
  };

  if (loading) return <LoadingSpinner message="Đang tải dữ liệu lịch dạy..." />;

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium flex items-center justify-between ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TEACHER FORM */}
      {isTeacher && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#24305E] text-white flex items-center gap-2.5">
            <CalendarClock className="w-5 h-5 text-[#F8E9A1]" />
            <div>
              <h3 className="font-bold text-sm">Tạo Đơn Thay Đổi Lịch Dạy (Dạy bù / Dạy thay)</h3>
              <p className="text-[11px] text-[#A8D0E6]">
                Đơn sẽ được gửi đến Phòng Đào tạo (Admin) duyệt. Khi duyệt đổi ngày, buổi cũ được đánh dấu Nghỉ và tự động tạo buổi dạy bù.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#24305E] mb-1.5">Lớp học phần</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#374785]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.sectionCode} — {c.course?.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#24305E] mb-1.5">
                  Buổi học cần thay đổi
                </label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#374785]"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Tuần {s.sessionNumber} — {new Date(s.sessionDate).toLocaleDateString('vi-VN')}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Type Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setChangeType('RESCHEDULE')}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  changeType === 'RESCHEDULE'
                    ? 'border-[#374785] bg-[#A8D0E6]/20 ring-2 ring-[#374785]/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm text-[#24305E]">
                  <CalendarClock className="w-4 h-4 text-[#374785]" />
                  <span>Báo nghỉ & Dạy bù ngày khác</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Đánh dấu buổi gốc là Nghỉ, tạo buổi dạy bù mới ở ngày đề xuất.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setChangeType('SUBSTITUTE')}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  changeType === 'SUBSTITUTE'
                    ? 'border-[#374785] bg-[#A8D0E6]/20 ring-2 ring-[#374785]/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm text-[#24305E]">
                  <UserCheck className="w-4 h-4 text-[#374785]" />
                  <span>Phân công Giảng viên dạy thay</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Giữ nguyên ngày học, cấp quyền điểm danh buổi đó cho giảng viên dạy thay.
                </p>
              </button>
            </div>

            {changeType === 'RESCHEDULE' ? (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#24305E] mb-1">
                    Ngày dạy bù đề xuất <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={proposedDate}
                    onChange={(e) => setProposedDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#24305E] mb-1">Phòng học bù</label>
                  <input
                    type="text"
                    value={proposedRoom}
                    onChange={(e) => setProposedRoom(e.target.value)}
                    placeholder="B1.02"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[#24305E] mb-1">Từ tiết</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={proposedStartPeriod}
                      onChange={(e) => setProposedStartPeriod(Number(e.target.value))}
                      className="w-full px-2 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#24305E] mb-1">Đến tiết</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={proposedEndPeriod}
                      onChange={(e) => setProposedEndPeriod(Number(e.target.value))}
                      className="w-full px-2 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <label className="block text-xs font-bold text-[#24305E] mb-1.5">
                  Chọn Giảng viên dạy thay <span className="text-rose-500">*</span>
                </label>
                <select
                  value={substituteTeacherId}
                  onChange={(e) => setSubstituteTeacherId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.teacherCode} — {t.fullName} ({t.title || 'Giảng viên'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#24305E] mb-1.5">
                Lý do thay đổi lịch <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Vd: Đi công tác hội thảo khoa học / Bận việc đột xuất / Đau ốm..."
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#374785]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#374785] hover:bg-[#24305E] text-white text-sm font-bold rounded-lg transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Đang gửi...' : 'Gửi Phòng Đào tạo duyệt'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LIST OF SCHEDULE CHANGE REQUESTS */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-bold text-[#24305E] text-base">
            {isAdmin
              ? 'Danh sách Đơn Thay đổi Lịch dạy cần Phòng Đào tạo duyệt'
              : isTeacher
              ? 'Đơn thay đổi lịch & Lịch dạy thay của bạn'
              : 'Thông báo thay đổi lịch học / Dạy bù của các lớp'}
          </h3>
        </div>

        <div className="divide-y divide-slate-100">
          {requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Chưa có yêu cầu thay đổi lịch dạy nào.
            </div>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-[#24305E] text-white">
                        {r.classSection?.sectionCode}
                      </span>
                      <span className="font-bold text-sm text-[#24305E]">
                        {r.classSection?.course?.name} — Tuần {r.session?.sessionNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          r.changeType === 'RESCHEDULE'
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : 'bg-purple-50 text-purple-700 border border-purple-200'
                        }`}
                      >
                        {r.changeType === 'RESCHEDULE' ? 'Nghỉ & Dạy bù' : 'Giảng viên dạy thay'}
                      </span>
                      {r.status === 'APPROVED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Đã duyệt
                        </span>
                      ) : r.status === 'REJECTED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700">
                          <XCircle className="w-3.5 h-3.5" /> Từ chối
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700">
                          <Clock className="w-3.5 h-3.5" /> Chờ Admin duyệt
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <p>
                        <strong>Giảng viên đề xuất:</strong> {r.requestedByTeacher?.fullName} (
                        {r.requestedByTeacher?.teacherCode}) •{' '}
                        <strong>Ngày gốc:</strong>{' '}
                        {r.session?.sessionDate
                          ? new Date(r.session.sessionDate).toLocaleDateString('vi-VN')
                          : ''}
                      </p>
                      {r.changeType === 'RESCHEDULE' ? (
                        <p className="text-[#374785] font-semibold">
                          → Lịch dạy bù: Ngày{' '}
                          {r.proposedDate
                            ? new Date(r.proposedDate).toLocaleDateString('vi-VN')
                            : ''}{' '}
                          • Phòng {r.proposedRoom || r.classSection?.room} • Tiết{' '}
                          {r.proposedStartPeriod || r.classSection?.startPeriod}–
                          {r.proposedEndPeriod || r.classSection?.endPeriod}
                        </p>
                      ) : (
                        <p className="text-purple-700 font-semibold">
                          → Giảng viên dạy thay: {r.substituteTeacher?.fullName} (
                          {r.substituteTeacher?.teacherCode})
                        </p>
                      )}
                      <p>
                        <strong>Lý do:</strong> {r.reason}
                      </p>
                      {r.adminNote && (
                        <p className="text-slate-700">
                          <strong>Phản hồi Phòng Đào tạo:</strong> {r.adminNote}
                        </p>
                      )}
                    </div>
                  </div>

                  {isAdmin && r.status === 'PENDING' && (
                    <div className="flex flex-col gap-2 min-w-[240px]">
                      <input
                        type="text"
                        placeholder="Ghi chú duyệt (không bắt buộc)..."
                        value={adminNotes[r.id] || ''}
                        onChange={(e) =>
                          setAdminNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-[#374785]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={reviewingId === r.id}
                          onClick={() => handleReview(r.id, 'APPROVED')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Duyệt
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === r.id}
                          onClick={() => handleReview(r.id, 'REJECTED')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-lg"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Từ chối
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
