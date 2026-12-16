import type { User } from '../types';

type StudentTokens = {
  accessToken: string;
  refreshToken: string;
  idleTimeoutMs: number;
};

type StudentSession = {
  startedAt: number;
  lastActivity: number;
  renewedThrough: number;
  lastRequest: number;
  refreshToken: string;
  idleTimeoutMs: number;
};

const key = 'studentSession';
const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'touchmove', 'input', 'click'];

export function readStudentSession(): StudentSession | null {
  try {
    const value: StudentSession | null = JSON.parse(localStorage.getItem(key) || 'null');
    if (!value || !value.refreshToken || !Number.isFinite(value.lastActivity) ||
        !Number.isFinite(value.idleTimeoutMs) || value.idleTimeoutMs <= 0) return null;
    return value;
  } catch {
    return null;
  }
}

export function saveLogin(user: User, tokens: StudentTokens) {
  localStorage.removeItem('idleLogout');
  if (user.role === 'STUDENT') {
    if (!tokens.refreshToken || !tokens.idleTimeoutMs) {
      throw new Error('Thiếu thông tin phiên sinh viên.');
    }
    const now = Date.now();
    const session: StudentSession = {
      startedAt: now, lastActivity: now, renewedThrough: now, lastRequest: now,
      refreshToken: tokens.refreshToken, idleTimeoutMs: tokens.idleTimeoutMs,
    };
    localStorage.setItem(key, JSON.stringify(session));
  } else {
    localStorage.removeItem(key);
  }
  localStorage.setItem('user', JSON.stringify(user));
  localStorage.setItem('token', tokens.accessToken);
}

export function clearSession(idle = false) {
  const duration = idle && readStudentSession()?.idleTimeoutMs;
  if (duration) localStorage.setItem('idleLogout', String(duration / 60_000));
  else localStorage.removeItem('idleLogout');
  localStorage.removeItem(key);
  localStorage.removeItem('user');
  localStorage.removeItem('token');
}

export function isIdle(session = readStudentSession()) {
  return !!session && Date.now() - session.lastActivity >= session.idleTimeoutMs;
}

// Kiểm tra cả khi tab bị trình duyệt tạm dừng, trước khi cho phép thao tác mới.
export function expireIfIdle(session = readStudentSession()) {
  if (!isIdle(session)) return false;
  clearSession(true);
  window.location.replace('/login');
  return true;
}

export function watchStudentActivity(
  refresh: (token: string, idleForMs: number) => Promise<StudentTokens>,
  onRenewed: (accessToken: string) => void
) {
  const initial = readStudentSession();
  if (!initial) return;
  let timer: number;
  let stopped = false;
  let refreshing = false;
  let lastInput = 0;

  function current() {
    const session = readStudentSession();
    if (stopped || !session || session.startedAt !== initial?.startedAt || expireIfIdle(session)) return;
    return session;
  }

  // Khi có thao tác, gộp nhiều sự kiện thành tối đa một lần gia hạn mỗi phút.
  // Không gia hạn theo các lần gọi API định kỳ, tải lại trang hoặc chuyển tab.
  function schedule() {
    window.clearTimeout(timer);
    const session = current();
    if (!session) return;
    const deadline = session.lastActivity + session.idleTimeoutMs;
    let next = deadline;
    if (!refreshing && session.lastActivity > session.renewedThrough) {
      const interval = Math.min(60_000, session.idleTimeoutMs / 4);
      next = Math.min(deadline, session.lastRequest + interval);
      if (next <= Date.now()) {
        void renew(session);
        return;
      }
    }
    timer = window.setTimeout(schedule, Math.max(0, next - Date.now()));
  }

  async function renew(session: StudentSession) {
    refreshing = true;
    session.lastRequest = Date.now();
    localStorage.setItem(key, JSON.stringify(session));
    schedule();
    try {
      const tokens = await refresh(session.refreshToken, Math.max(0, Date.now() - session.lastActivity));
      const latest = current();
      if (!latest || latest.refreshToken !== session.refreshToken) return;
      latest.refreshToken = tokens.refreshToken;
      latest.idleTimeoutMs = tokens.idleTimeoutMs;
      latest.renewedThrough = session.lastActivity;
      localStorage.setItem(key, JSON.stringify(latest));
      localStorage.setItem('token', tokens.accessToken);
      onRenewed(tokens.accessToken);
    } catch {
      // 401 do API xử lý. Lỗi mạng tạm thời sẽ thử lại trong thời hạn phiên.
    } finally {
      refreshing = false;
      if (!stopped) schedule();
    }
  }

  function activity(event: Event) {
    if (!event.isTrusted || document.hidden) return;
    const now = Date.now();
    if (now - lastInput < 1000) return;
    const session = current();
    if (!session) return;
    lastInput = now;
    session.lastActivity = now;
    localStorage.setItem(key, JSON.stringify(session));
    schedule();
  }

  const sync = (event: StorageEvent) => {
    if (event.key === key) schedule();
  };
  for (const name of activityEvents) {
    window.addEventListener(name, activity, { capture: true, passive: true });
  }
  window.addEventListener('storage', sync);
  window.addEventListener('pageshow', schedule);
  window.addEventListener('focus', schedule);
  document.addEventListener('visibilitychange', schedule);
  schedule();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    for (const name of activityEvents) window.removeEventListener(name, activity, true);
    window.removeEventListener('storage', sync);
    window.removeEventListener('pageshow', schedule);
    window.removeEventListener('focus', schedule);
    document.removeEventListener('visibilitychange', schedule);
  };
}
