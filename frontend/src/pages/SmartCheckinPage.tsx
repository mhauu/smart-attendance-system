import React, { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import api from '../api/client';
import { notifyWarningsChanged } from '../attendance';
import { useAuthStore } from '../stores/authStore';
import { InlineSpinner, LoadingSpinner } from '../components/LoadingSpinner';
import {
  QrCode,
  KeyRound,
  MapPin,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Clock,
  Camera,
  Power,
  Users,
} from 'lucide-react';

function getOrCreateDeviceId(): string {
  // The old key may contain a truncated user-agent prefix shared by other browsers.
  const key = 'edu_device_id_v2';
  const storedId = localStorage.getItem(key);
  if (storedId) return storedId;

  // randomUUID requires a secure context. Keep HTTP development usable too.
  const deviceId =
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0')
    ).join('');
  localStorage.setItem(key, deviceId);
  return deviceId;
}

export const SmartCheckinPage: React.FC = () => {
  const { user } = useAuthStore();
  const isStudent = user?.role === 'STUDENT';

  // ─── TEACHER STATE ─────────────────────────────────────────
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [lateAfterMinutes, setLateAfterMinutes] = useState(10);
  const [rotationSeconds, setRotationSeconds] = useState(45);
  const [radiusMeters, setRadiusMeters] = useState(300);
  const [centerLat, setCenterLat] = useState<number>(10.87);
  const [centerLng, setCenterLng] = useState<number>(106.803);
  const [checkIpEnabled, setCheckIpEnabled] = useState(true);
  const [liveState, setLiveState] = useState<any>(null);
  const [opening, setOpening] = useState(false);
  const [closeAction, setCloseAction] = useState<'discard' | 'markAbsent' | null>(null);
  const closing = closeAction !== null;

  // ─── STUDENT STATE ─────────────────────────────────────────
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [studentTab, setStudentTab] = useState<'otp' | 'qr'>('otp');
  const [otpInput, setOtpInput] = useState('');
  const [selectedCheckinId, setSelectedCheckinId] = useState<string>('');
  const [gps, setGps] = useState<{ lat: number | null; lng: number | null; status: string }>({
    lat: null,
    lng: null,
    status: 'Đang lấy tọa độ GPS...',
  });
  const [submittingCheckin, setSubmittingCheckin] = useState(false);
  const [checkinResult, setCheckinResult] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [scannerActive, setScannerActive] = useState(false);

  // ─── INITIAL LOAD ──────────────────────────────────────────
  useEffect(() => {
    if (isStudent) {
      fetchStudentActive();
      requestGps();
    } else {
      api
        .get('/academic/classes')
        .then((res) => {
          const list = res.data.data || [];
          setClasses(list);
          if (list.length > 0) setSelectedClassId(list[0].id);
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [isStudent]);

  useEffect(() => {
    if (isStudent || !selectedClassId) return;
    api
      .get(`/academic/classes/${selectedClassId}`)
      .then((res) => {
        const valid = (res.data.data?.sessions || []).filter((s: any) => s.status !== 'CANCELLED');
        setSessions(valid);
        setSelectedSessionId(valid[0]?.id || '');
      })
      .catch(console.error);
  }, [isStudent, selectedClassId]);

  // ─── TEACHER POLLING (ONLY WHEN LIVE SESSION IS ACTIVE) ───
  useEffect(() => {
    if (!liveState?.id || !liveState?.isActive || closing) return;
    const controller = new AbortController();
    const interval = setInterval(async () => {
      try {
        const res = await api.get(`/checkin/${liveState.id}/live`, { signal: controller.signal });
        if (!controller.signal.aborted) setLiveState(res.data.data);
      } catch {
        // Ignore transient poll errors
      }
    }, 3000);
    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [liveState?.id, liveState?.isActive, closing]);

  // ─── CLEANUP QR SCANNER ON UNMOUNT / TAB CHANGE ───────────
  useEffect(() => {
    return () => {
      stopQrScanner();
    };
  }, []);

  const fetchStudentActive = async () => {
    setLoading(true);
    try {
      const res = await api.get('/checkin/student/active');
      const list = res.data.data || [];
      setActiveSessions(list);
      if (list.length > 0 && !selectedCheckinId) {
        setSelectedCheckinId(list[0].checkinSessionId);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const requestGps = (forTeacher = false) => {
    if (!navigator.geolocation) {
      setGps({ lat: null, lng: null, status: 'Trình duyệt không hỗ trợ GPS.' });
      return;
    }
    setGps((prev) => ({ ...prev, status: 'Đang xác định vị trí GPS...' }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (forTeacher) {
          setCenterLat(lat);
          setCenterLng(lng);
        }
        setGps({ lat, lng, status: `Đã lấy GPS (${lat}, ${lng})` });
      },
      () => {
        setGps({
          lat: null,
          lng: null,
          status: 'Không thể lấy GPS (hãy cấp quyền vị trí trên trình duyệt).',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // ─── TEACHER ACTIONS ───────────────────────────────────────
  const handleOpenCheckin = async () => {
    if (!selectedSessionId) return;
    setOpening(true);
    setErrorMsg('');
    try {
      const res = await api.post('/checkin/open', {
        sessionId: selectedSessionId,
        durationMinutes,
        lateAfterMinutes,
        rotationSeconds,
        centerLat,
        centerLng,
        radiusMeters,
        checkIpEnabled,
      });
      setLiveState(res.data.data);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Không thể mở phiên điểm danh.');
    } finally {
      setOpening(false);
    }
  };

  const handleCloseCheckin = async (markAbsentForMissing: boolean) => {
    if (!liveState?.id || closing || opening) return;
    setCloseAction(markAbsentForMissing ? 'markAbsent' : 'discard');
    setErrorMsg('');
    try {
      await api.post(`/checkin/${liveState.id}/close`, { markAbsentForMissing });
      if (markAbsentForMissing) notifyWarningsChanged();
      try {
        const res = await api.get(`/checkin/${liveState.id}/live`);
        setLiveState(res.data.data);
      } catch {
        setLiveState(null);
        setErrorMsg('Đã đóng phiên nhưng chưa tải được kết quả. Vui lòng kiểm tra sổ điểm danh.');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Lỗi khi đóng phiên điểm danh.');
    } finally {
      setCloseAction(null);
    }
  };

  const handleResolveViolation = async (violationId: string, action: 'APPROVED' | 'REJECTED') => {
    try {
      await api.patch(`/checkin/violations/${violationId}/resolve`, { action });
      if (liveState?.id) {
        const res = await api.get(`/checkin/${liveState.id}/live`);
        setLiveState(res.data.data);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Không thể xử lý vi phạm.');
    }
  };

  // ─── STUDENT ACTIONS ───────────────────────────────────────
  const submitCheckin = async (otp: string, checkinSessionId?: string) => {
    setSubmittingCheckin(true);
    setErrorMsg('');
    setCheckinResult(null);
    try {
      const res = await api.post('/checkin/student/submit', {
        checkinSessionId: checkinSessionId || selectedCheckinId || undefined,
        otp: otp.trim(),
        lat: gps.lat,
        lng: gps.lng,
        deviceHash: getOrCreateDeviceId(),
      });
      const result = res.data.data;
      setCheckinResult(result);
      setOtpInput('');
      setActiveSessions(prev => prev.map(session =>
        session.checkinSessionId === result.checkinSessionId
          ? { ...session, alreadyCheckedIn: true, myRecord: result, myViolations: result.violations }
          : session
      ));
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Điểm danh thất bại. Vui lòng kiểm tra mã.');
    } finally {
      setSubmittingCheckin(false);
    }
  };

  const startQrScanner = async () => {
    setErrorMsg('');
    try {
      if (scannerRef.current) {
        await stopQrScanner();
      }
      const scanner = new Html5Qrcode('qr-reader-container');
      scannerRef.current = scanner;
      setScannerActive(true);
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          try {
            const parsed = JSON.parse(decodedText);
            if (parsed?.o) {
              await stopQrScanner();
              await submitCheckin(String(parsed.o), parsed.c);
            }
          } catch {
            if (/^\d{6}$/.test(decodedText.trim())) {
              await stopQrScanner();
              await submitCheckin(decodedText.trim());
            }
          }
        },
        () => {
          // ignore scan frames without QR
        }
      );
    } catch {
      setScannerActive(false);
      setErrorMsg('Không thể mở Camera. Vui lòng cấp quyền camera hoặc chuyển sang nhập mã OTP 6 số.');
    }
  };

  const stopQrScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScannerActive(false);
  };

  if (loading) return <LoadingSpinner message="Đang khởi tạo phân hệ điểm danh QR/OTP..." />;

  // ═══════════════════════════════════════════════════════════
  // STUDENT VIEW
  // ═══════════════════════════════════════════════════════════
  if (isStudent) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        {/* GPS Status Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <MapPin className={`w-4 h-4 ${gps.lat ? 'text-emerald-600' : 'text-amber-500'}`} />
            <span className="font-semibold text-[#24305E]">{gps.status}</span>
          </div>
          <button
            type="button"
            onClick={() => requestGps(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#24305E] rounded-lg"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Cập nhật GPS
          </button>
        </div>

        {/* VIOLATION OR SUCCESS FEEDBACK ON STUDENT SCREEN */}
        {checkinResult && (
          <div
            className={`p-5 rounded-xl border-2 space-y-2 ${
              checkinResult.isFlagged
                ? 'bg-rose-50 border-rose-500 text-rose-900'
                : 'bg-emerald-50 border-emerald-400 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-base">
              {checkinResult.isFlagged ? (
                <>
                  <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0" />
                  <span>CẢNH BÁO VI PHẠM ĐIỂM DANH (GHI NHẬN TẠM)</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  <span>ĐIỂM DANH THÀNH CÔNG!</span>
                </>
              )}
            </div>
            <p className="text-sm">
              Lớp <strong>{checkinResult.sectionCode}</strong> ({checkinResult.courseName}) — Tuần{' '}
              {checkinResult.sessionNumber} • Trạng thái:{' '}
              <strong>{checkinResult.status === 'LATE' ? 'Đi trễ' : 'Có mặt'}</strong>
            </p>
            {checkinResult.studentAlert && (
              <div className="p-3 bg-rose-100/80 border border-rose-300 rounded-lg text-xs font-semibold text-rose-800">
                {checkinResult.studentAlert}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {/* Active Sessions for Student */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#24305E] text-sm">
              Phiên điểm danh đang mở ({activeSessions.length})
            </h3>
            <button
              type="button"
              onClick={fetchStudentActive}
              className="text-xs font-semibold text-[#374785] hover:underline flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Làm mới
            </button>
          </div>

          {activeSessions.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              Hiện chưa có lớp nào đang mở điểm danh QR/OTP. Bạn vẫn có thể nhập mã OTP trực tiếp bên dưới ngay khi giảng viên mở.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeSessions.map((s) => (
                <button
                  key={s.checkinSessionId}
                  type="button"
                  onClick={() => setSelectedCheckinId(s.checkinSessionId)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    selectedCheckinId === s.checkinSessionId
                      ? 'border-[#374785] bg-[#A8D0E6]/20 ring-2 ring-[#374785]/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#24305E]">{s.sectionCode}</span>
                    {s.alreadyCheckedIn ? (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          s.myRecord?.isFlagged
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {s.myRecord?.isFlagged ? 'Đã điểm danh (Cờ vi phạm)' : 'Đã điểm danh'}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Đang mở
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-700 mt-1">{s.courseName}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tuần {s.sessionNumber} • Phòng {s.room} • GV: {s.teacherName}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* OTP / QR Check-in Box */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="grid grid-cols-2 border-b border-slate-200">
            <button
              type="button"
              onClick={() => {
                stopQrScanner();
                setStudentTab('otp');
              }}
              className={`py-3.5 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                studentTab === 'otp'
                  ? 'bg-[#24305E] text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <KeyRound className="w-4 h-4" /> Nhập mã OTP 6 số
            </button>
            <button
              type="button"
              onClick={() => setStudentTab('qr')}
              className={`py-3.5 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                studentTab === 'qr'
                  ? 'bg-[#24305E] text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <QrCode className="w-4 h-4" /> Quét mã QR
            </button>
          </div>

          <div className="p-6">
            {studentTab === 'otp' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitCheckin(otpInput);
                }}
                className="space-y-4 max-w-sm mx-auto text-center"
              >
                <p className="text-xs text-slate-500">
                  Nhập 6 chữ số đang hiển thị trên màn hình máy chiếu của giảng viên
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full text-center text-3xl font-extrabold tracking-[0.5em] py-3.5 border-2 border-[#374785]/40 rounded-xl text-[#24305E] focus:border-[#374785] outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingCheckin || otpInput.length !== 6}
                  aria-busy={submittingCheckin}
                  className="inline-flex items-center justify-center gap-2 w-full py-3 bg-[#374785] hover:bg-[#24305E] disabled:bg-slate-300 text-white font-bold rounded-xl text-sm transition-colors"
                >
                  {submittingCheckin && <InlineSpinner />}
                  {submittingCheckin ? 'Đang xác thực GPS & IP...' : 'Xác nhận Điểm danh'}
                </button>
              </form>
            ) : (
              <div className="space-y-4 text-center">
                <div
                  id="qr-reader-container"
                  className="mx-auto max-w-xs rounded-xl overflow-hidden bg-slate-900 min-h-[220px] flex items-center justify-center text-slate-400 text-xs"
                >
                  {!scannerActive && 'Nhấn nút bên dưới để bật Camera quét QR'}
                </div>
                <div className="flex justify-center gap-3">
                  {!scannerActive ? (
                    <button
                      type="button"
                      onClick={startQrScanner}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#374785] hover:bg-[#24305E] text-white text-sm font-bold rounded-xl"
                    >
                      <Camera className="w-4 h-4" /> Bật Camera quét QR
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopQrScanner}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-rose-500 hover:bg-rose-600 text-white text-sm font-bold rounded-xl"
                    >
                      <XCircle className="w-4 h-4" /> Tắt Camera
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // TEACHER / ADMIN VIEW (PROJECTOR CONSOLE + VIOLATION MONITOR)
  // ═══════════════════════════════════════════════════════════
  const unresolvedViolations = (liveState?.violations || []).filter((v: any) => !v.isResolved);

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {/* Setup Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-[#24305E] text-base flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#374785]" />
              Mở Phiên Điểm Danh Thông Minh (QR Động / OTP 6 số + GPS & IP)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mã QR & OTP tự động đổi mới theo chu kỳ chống gian lận. Hệ thống tự động kiểm tra GPS và trùng IP/thiết bị.
            </p>
          </div>
          <button
            type="button"
            onClick={() => requestGps(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#A8D0E6]/35 hover:bg-[#A8D0E6]/55 text-[#24305E] text-xs font-bold rounded-lg transition-colors"
          >
            <MapPin className="w-4 h-4 text-[#374785]" />
            Lấy GPS hiện tại làm tâm lớp
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-[#24305E] mb-1">Lớp học phần</label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.sectionCode} — {c.course?.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-[#24305E] mb-1">Buổi học</label>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  Tuần {s.sessionNumber} {s.isMakeup ? '(Dạy bù)' : ''} —{' '}
                  {new Date(s.sessionDate).toLocaleDateString('vi-VN')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#24305E] mb-1">Thời lượng (phút)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#24305E] mb-1">Bán kính GPS (m)</label>
            <input
              type="number"
              min={20}
              max={5000}
              value={radiusMeters}
              onChange={(e) => setRadiusMeters(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              <span>Đổi mã sau (giây):</span>
              <input
                type="number"
                min={15}
                max={300}
                value={rotationSeconds}
                onChange={(e) => setRotationSeconds(Number(e.target.value))}
                className="w-16 px-2 py-1 border border-slate-300 rounded text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span>Tính trễ sau (phút):</span>
              <input
                type="number"
                min={1}
                max={60}
                value={lateAfterMinutes}
                onChange={(e) => setLateAfterMinutes(Number(e.target.value))}
                className="w-16 px-2 py-1 border border-slate-300 rounded text-xs"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#24305E] cursor-pointer">
              <input
                type="checkbox"
                checked={checkIpEnabled}
                onChange={(e) => setCheckIpEnabled(e.target.checked)}
                className="rounded"
              />
              <span>Cảnh báo trùng IP</span>
            </label>
            <span className="text-[11px] text-slate-400">
              Tâm GPS: {centerLat}, {centerLng}
            </span>
          </div>

          <button
            type="button"
            disabled={opening || closing || !selectedSessionId}
            aria-busy={opening}
            onClick={handleOpenCheckin}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#24305E] hover:bg-[#374785] text-white text-xs font-bold rounded-lg transition-colors"
          >
            {opening ? <InlineSpinner /> : <QrCode className="w-4 h-4 text-[#F8E9A1]" />}
            <span>{opening ? 'Đang mở phiên...' : 'Mở phiên & Chiếu QR/OTP'}</span>
          </button>
        </div>
      </div>

      {/* LIVE PROJECTOR + VIOLATION MONITOR */}
      {liveState && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Projector QR & OTP */}
          <div className="lg:col-span-5 bg-[#24305E] text-white rounded-2xl p-6 shadow-lg flex flex-col items-center justify-between space-y-5">
            <div className="w-full flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A8D0E6]">
                  {liveState.classInfo?.sectionCode} • Tuần {liveState.classInfo?.sessionNumber}
                </span>
                <h4 className="font-bold text-base">{liveState.classInfo?.courseName}</h4>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  liveState.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {closing ? 'Đang đóng' : liveState.isActive ? 'Đang mở' : 'Đã đóng'}
              </span>
            </div>

            {liveState.isActive && liveState.qrPayload ? (
              <>
                <div className="bg-white p-5 rounded-2xl shadow-inner">
                  <QRCodeSVG value={liveState.qrPayload} size={220} level="M" />
                </div>

                <div className="text-center space-y-1">
                  <p className="text-xs text-[#A8D0E6] uppercase tracking-widest font-semibold">
                    Mã OTP 6 chữ số
                  </p>
                  <div className="text-5xl font-black tracking-[0.25em] text-[#F8E9A1]">
                    {liveState.currentOtp}
                  </div>
                  <p className="text-xs text-slate-300 flex items-center justify-center gap-1.5 pt-1">
                    <Clock className="w-3.5 h-3.5 text-[#F8E9A1]" />
                    Tự động đổi mã mới sau <strong>{liveState.secondsRemaining}s</strong>
                  </p>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-slate-300 text-sm">
                Phiên điểm danh đã kết thúc.
              </div>
            )}

            {liveState.isActive && (
              <div className="w-full flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  disabled={closing || opening}
                  aria-busy={closeAction === 'discard'}
                  onClick={() => handleCloseCheckin(false)}
                  className="flex-1 px-2 py-2.5 bg-white/10 hover:bg-white/20 disabled:cursor-wait text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5"
                >
                  {closeAction === 'discard' ? <InlineSpinner /> : <Power className="w-4 h-4 shrink-0" />}
                  {closeAction === 'discard' ? 'Đang đóng phiên...' : 'Đóng phiên không lưu'}
                </button>
                <button
                  type="button"
                  disabled={closing || opening}
                  aria-busy={closeAction === 'markAbsent'}
                  onClick={() => handleCloseCheckin(true)}
                  className="flex-1 px-2 py-2.5 bg-[#F76C6C] hover:bg-rose-600 disabled:cursor-wait text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5"
                >
                  {closeAction === 'markAbsent' && <InlineSpinner />}
                  {closeAction === 'markAbsent' ? 'Đang đóng phiên và đánh vắng...' : 'Đóng & Đánh vắng SV chưa điểm danh'}
                </button>
              </div>
            )}
          </div>

          {/* Right: Live Violations & Checked-in List */}
          <div className="lg:col-span-7 space-y-5">
            {/* RED VIOLATION ALERT MONITOR */}
            <div
              className={`rounded-xl border-2 overflow-hidden ${
                unresolvedViolations.length > 0
                  ? 'border-rose-400 bg-rose-50/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="px-5 py-3.5 bg-rose-600 text-white flex items-center justify-between">
                <h4 className="font-bold text-sm flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  Cảnh báo Vi phạm Điểm danh (IP / Thiết bị / GPS)
                </h4>
                <span className="px-2.5 py-0.5 rounded-full bg-white text-rose-700 text-xs font-extrabold">
                  {unresolvedViolations.length} chưa xử lý
                </span>
              </div>

              <div className="divide-y divide-rose-100 max-h-64 overflow-y-auto">
                {(liveState.violations || []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    Chưa phát hiện vi phạm IP hoặc GPS nào trong phiên này.
                  </p>
                ) : (
                  liveState.violations.map((v: any) => (
                    <div key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-rose-900">
                            {v.student?.fullName} ({v.student?.studentCode})
                          </span>
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                            {v.violationType === 'GPS_OUT_OF_RANGE'
                              ? 'SAI VỊ TRÍ GPS'
                              : v.violationType === 'DUPLICATE_DEVICE'
                              ? 'TRÙNG THIẾT BỊ'
                              : 'TRÙNG IP'}
                          </span>
                        </div>
                        <p className="text-xs text-rose-800">{v.details}</p>
                      </div>

                      {!v.isResolved ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleResolveViolation(v.id, 'APPROVED')}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg"
                          >
                            Chấp nhận
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveViolation(v.id, 'REJECTED')}
                            className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg"
                          >
                            Hủy (Đánh vắng)
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-bold text-slate-500">
                          {v.resolutionAction === 'APPROVED' ? 'Đã chấp nhận' : 'Đã đánh vắng'}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* LIVE CHECKED-IN STUDENTS */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h4 className="font-bold text-sm text-[#24305E] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#374785]" />
                  Sinh viên đã điểm danh ({liveState.checkedInCount}/{liveState.classInfo?.totalStudents})
                </h4>
              </div>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {(liveState.records || []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    Đang chờ sinh viên quét mã QR hoặc nhập OTP...
                  </p>
                ) : (
                  liveState.records.map((r: any) => (
                    <div key={r.id} className="px-5 py-3 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-[#24305E]">{r.student?.fullName}</span>{' '}
                        <span className="text-slate-400">({r.student?.studentCode})</span>
                        {r.checkinIp && (
                          <span className="ml-2 text-[10px] text-slate-400">IP: {r.checkinIp}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {r.isFlagged && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px]">
                            Cờ vi phạm
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            r.status === 'PRESENT'
                              ? 'bg-emerald-50 text-emerald-700'
                              : r.status === 'LATE'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {r.status === 'PRESENT'
                            ? 'Có mặt'
                            : r.status === 'LATE'
                            ? 'Đi trễ'
                            : 'Vắng'}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
