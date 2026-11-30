import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useAuthStore } from '../stores/authStore';
import { LoadingSpinner } from '../components/LoadingSpinner';
import {
  FileText,
  Upload,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Image as ImageIcon,
  X,
  Send,
} from 'lucide-react';

export const LeaveRequestsPage: React.FC = () => {
  const { user } = useAuthStore();
  const isStudent = user?.role === 'STUDENT';
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Student form state
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [quota, setQuota] = useState<any>(null);
  const [reason, setReason] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Review / Image modal state
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [teacherNote, setTeacherNote] = useState('');

  const fetchRequests = async () => {
    try {
      const query = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
      const res = await api.get(`/leaves${query}`);
      setRequests(res.data.data || []);
    } catch (err) {
      console.error('Lỗi tải danh sách đơn nghỉ:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [statusFilter]);

  useEffect(() => {
    if (!isStudent) return;
    api
      .get('/academic/classes')
      .then((res) => {
        const list = res.data.data || [];
        setClasses(list);
        if (list.length > 0) setSelectedClassId(list[0].id);
      })
      .catch(console.error);
  }, [isStudent]);

  useEffect(() => {
    if (!isStudent || !selectedClassId) return;
    Promise.all([
      api.get(`/academic/classes/${selectedClassId}`),
      api.get(`/leaves/quota/${selectedClassId}`),
    ])
      .then(([clsRes, quotaRes]) => {
        const allSessions = (clsRes.data.data?.sessions || []).filter(
          (s: any) => s.status !== 'CANCELLED'
        );
        setSessions(allSessions);
        setSelectedSessionId(allSessions[0]?.id || '');
        setQuota(quotaRes.data.data);
      })
      .catch(console.error);
  }, [isStudent, selectedClassId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setProofFile(file);
    if (file) {
      setProofPreview(URL.createObjectURL(file));
    } else {
      setProofPreview('');
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || !selectedSessionId || !reason.trim()) return;
    setSubmitting(true);
    setMessage(null);

    try {
      const formData = new FormData();
      formData.append('classSectionId', selectedClassId);
      formData.append('sessionId', selectedSessionId);
      formData.append('reason', reason.trim());
      if (proofFile) {
        formData.append('proofImage', proofFile);
      }

      const res = await api.post('/leaves', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMessage({ type: 'success', text: res.data.message || 'Đã gửi đơn xin nghỉ học!' });
      setReason('');
      setProofFile(null);
      setProofPreview('');

      // Refresh requests & quota
      const [_, quotaRes] = await Promise.all([
        fetchRequests(),
        api.get(`/leaves/quota/${selectedClassId}`),
      ]);
      setQuota(quotaRes.data.data);
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Không thể gửi đơn xin nghỉ học.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    setReviewingId(id);
    setMessage(null);
    try {
      const res = await api.patch(`/leaves/${id}/review`, {
        status,
        teacherNote: teacherNote.trim() || undefined,
      });
      setMessage({ type: 'success', text: res.data.message });
      setTeacherNote('');
      await fetchRequests();
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Không thể xử lý đơn xin nghỉ.',
      });
    } finally {
      setReviewingId(null);
    }
  };

  const renderStatusBadge = (status: string) => {
    if (status === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5" /> Đã duyệt (Có phép)
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="w-3.5 h-3.5" /> Từ chối
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <Clock className="w-3.5 h-3.5" /> Chờ giảng viên duyệt
      </span>
    );
  };

  if (loading) return <LoadingSpinner message="Đang tải đơn xin nghỉ học..." />;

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

      {/* STUDENT FORM: Nộp đơn xin nghỉ có minh chứng */}
      {isStudent && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#24305E] text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-[#F8E9A1]" />
              <div>
                <h3 className="font-bold text-sm">Tạo Đơn Xin Nghỉ Học Có Phép</h3>
                <p className="text-[11px] text-[#A8D0E6]">
                  Nghỉ có phép được tối đa 2 buổi/môn không tính vào cấm thi. Vắng từ 3 buổi không phép sẽ bị cấm thi và không thể nộp đơn.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmitLeave} className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#24305E] mb-1.5">
                  Lớp học phần
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#374785] outline-none"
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
                  Buổi học xin nghỉ
                </label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#374785] outline-none"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Tuần {s.sessionNumber} {s.isMakeup ? '(Dạy bù)' : ''} —{' '}
                      {new Date(s.sessionDate).toLocaleDateString('vi-VN')}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {quota && (
              <div
                className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  quota.canSubmit
                    ? 'bg-[#A8D0E6]/20 border-[#A8D0E6] text-[#24305E]'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div className="space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    {!quota.canSubmit && <AlertTriangle className="w-4 h-4 text-rose-600" />}
                    <span>
                      Hạn mức nghỉ có phép: {quota.approvedExcusedCount}/{quota.maxExcusedAllowed} buổi
                      {quota.pendingLeaveCount > 0 && ` (${quota.pendingLeaveCount} đơn chờ duyệt)`}
                    </span>
                  </div>
                  <div>
                    Vắng không phép hiện tại: <strong>{quota.unexcusedCount}/{quota.maxAbsentAllowed}</strong> buổi (ngưỡng cấm thi).
                  </div>
                  {quota.blockReason && (
                    <p className="font-semibold text-rose-700 mt-1">{quota.blockReason}</p>
                  )}
                </div>
                <span
                  className={`px-3 py-1 rounded-full font-bold text-xs shrink-0 ${
                    quota.canSubmit ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-200 text-rose-900'
                  }`}
                >
                  {quota.canSubmit ? `Còn ${quota.remainingExcused} lượt có phép` : 'Đã khóa nộp đơn'}
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#24305E] mb-1.5">
                Lý do xin nghỉ <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Trình bày rõ lý do xin nghỉ (vd: Sốt cao đi khám bệnh có giấy xác nhận của bệnh viện...)"
                disabled={quota && !quota.canSubmit}
                required
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-[#374785] outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#24305E] mb-1.5">
                Ảnh minh chứng (Giấy khám bệnh, đơn xác nhận... tối đa 3MB)
              </label>
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-lg text-xs font-semibold text-[#24305E] cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#374785]" />
                  <span>{proofFile ? proofFile.name : 'Chọn ảnh minh chứng (JPG/PNG)'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    disabled={quota && !quota.canSubmit}
                    className="hidden"
                  />
                </label>
                {proofPreview && (
                  <div className="relative">
                    <img
                      src={proofPreview}
                      alt="Minh chứng"
                      className="h-16 w-24 object-cover rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setProofFile(null);
                        setProofPreview('');
                      }}
                      className="absolute -top-2 -right-2 bg-rose-500 text-white rounded-full p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || (quota && !quota.canSubmit)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#374785] hover:bg-[#24305E] disabled:bg-slate-300 text-white text-sm font-bold rounded-lg transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Đang gửi đơn...' : 'Gửi đơn đến Giảng viên'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LIST OF LEAVE REQUESTS */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-[#24305E] text-base">
              {isStudent ? 'Lịch sử đơn xin nghỉ của bạn' : 'Danh sách đơn xin nghỉ cần duyệt'}
            </h3>
            <p className="text-xs text-slate-500">
              Tổng cộng {requests.length} đơn xin nghỉ học
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'PENDING', label: 'Chờ duyệt' },
              { id: 'APPROVED', label: 'Đã duyệt' },
              { id: 'REJECTED', label: 'Từ chối' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#24305E] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Chưa có đơn xin nghỉ học nào trong mục này.
            </div>
          ) : (
            requests.map((req) => (
              <div key={req.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#24305E] text-sm">
                        {req.student?.fullName} ({req.student?.studentCode})
                      </span>
                      <span className="text-xs px-2 py-0.5 bg-[#A8D0E6]/35 text-[#24305E] font-semibold rounded">
                        {req.classSection?.sectionCode} — {req.classSection?.course?.name}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">
                        Tuần {req.session?.sessionNumber} (
                        {req.session?.sessionDate
                          ? new Date(req.session.sessionDate).toLocaleDateString('vi-VN')
                          : ''}
                        )
                      </span>
                      {renderStatusBadge(req.status)}
                    </div>

                    <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <strong>Lý do:</strong> {req.reason}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      {req.proofImageUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(req.proofImageUrl)}
                          className="inline-flex items-center gap-1.5 text-[#374785] font-semibold hover:underline"
                        >
                          <ImageIcon className="w-4 h-4" />
                          <span>Xem ảnh minh chứng</span>
                        </button>
                      )}
                      {req.teacherNote && (
                        <span className="text-slate-600">
                          <strong>Phản hồi GV:</strong> {req.teacherNote}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Teacher / Admin Approval Actions */}
                  {!isStudent && req.status === 'PENDING' && (
                    <div className="flex flex-col gap-2 min-w-[240px]">
                      <input
                        type="text"
                        placeholder="Ghi chú phản hồi (không bắt buộc)..."
                        value={teacherNote}
                        onChange={(e) => setTeacherNote(e.target.value)}
                        className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-[#374785]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => handleReview(req.id, 'APPROVED')}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Duyệt (Có phép)
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => handleReview(req.id, 'REJECTED')}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-lg transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Từ chối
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

      {/* Proof Image Modal */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h4 className="font-bold text-sm text-[#24305E]">Ảnh minh chứng xin nghỉ học</h4>
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex justify-center bg-slate-100">
              <img
                src={previewImageUrl}
                alt="Minh chứng"
                className="max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
