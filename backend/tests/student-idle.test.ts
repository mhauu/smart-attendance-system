import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { AuthService } from '../src/services/auth.service';
import {
  generateAccessToken, generateRefreshToken, verifyAccessToken, verifyRefreshToken,
} from '../src/utils/jwt.utils';
import {
  clearSession, expireIfIdle, readStudentSession, saveLogin, watchStudentActivity,
} from '../../frontend/src/stores/studentSession';

const findUnique = vi.hoisted(() => {
  vi.stubEnv('JWT_SECRET', 'access-test');
  vi.stubEnv('JWT_REFRESH_SECRET', 'refresh-test');
  vi.stubEnv('JWT_ACCESS_EXPIRES_IN', '2h');
  vi.stubEnv('JWT_REFRESH_EXPIRES_IN', '7d');
  vi.stubEnv('STUDENT_IDLE_MINUTES', undefined);
  return vi.fn();
});
vi.mock('../src/lib/prisma', () => ({ prisma: { user: { findUnique } } }));

const student = { id: 'sv', email: 'sv@example.org', fullName: 'Sinh viên', role: 'STUDENT' } as const;
const minute = 60_000;
const tokens = { accessToken: 'a', refreshToken: 'r', idleTimeoutMs: 3 * minute };
const renewed = { ...tokens, accessToken: 'b', refreshToken: 's' };
const refresh = vi.fn();
const redirect = vi.fn();
const listeners = new Map<string, Set<Function>>();
const emit = (name: string, event: object = { isTrusted: true }) =>
  listeners.get(name)?.forEach(listener => listener(event));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
  vi.resetAllMocks();
  listeners.clear();
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  });
  const events = {
    addEventListener(name: string, fn: Function) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(fn);
    },
    removeEventListener: (name: string, fn: Function) => listeners.get(name)?.delete(fn),
  };
  vi.stubGlobal('window', { ...events, setTimeout, clearTimeout, location: { replace: redirect } });
  vi.stubGlobal('document', { ...events, hidden: false });
  refresh.mockResolvedValue(renewed);
  findUnique.mockResolvedValue({ ...student, isActive: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Phiên đăng nhập sinh viên', () => {
  it('không kéo dài phiên khi tải lại, kiểm tra nền hoặc chỉ chuyển tab', () => {
    saveLogin(student, tokens);
    const stop = watchStudentActivity(refresh, vi.fn());
    vi.advanceTimersByTime(2 * minute);
    stop?.();
    expect(expireIfIdle()).toBe(false);
    watchStudentActivity(refresh, vi.fn());
    emit('focus');
    emit('visibilitychange');
    emit('click', { isTrusted: false });
    vi.advanceTimersByTime(minute - 1);
    expect(redirect).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(redirect).toHaveBeenCalledWith('/login');
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(readStudentSession()).toBeNull();
    expect(localStorage.getItem('idleLogout')).toBe('3');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('gia hạn từ lần thao tác cuối và gộp nhiều sự kiện trong một phút', async () => {
    saveLogin(student, tokens);
    watchStudentActivity(refresh, vi.fn());
    vi.advanceTimersByTime(10_000);
    emit('pointerdown');
    vi.advanceTimersByTime(20_000);
    emit('keydown');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith('r', 15_000);
    expect(localStorage.getItem('token')).toBe('b');
    vi.advanceTimersByTime(2 * minute);
    expect(redirect).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30_000);
    expect(redirect).toHaveBeenCalledOnce();
  });

  it('đọc mốc hoạt động chung giữa các tab và không hồi sinh phiên khi máy thức dậy', () => {
    saveLogin(student, tokens);
    watchStudentActivity(refresh, vi.fn());
    vi.advanceTimersByTime(2 * minute);
    localStorage.setItem('studentSession', JSON.stringify({
      ...readStudentSession(), lastActivity: Date.now(), renewedThrough: Date.now(),
    }));
    emit('storage', { key: 'studentSession' });
    vi.advanceTimersByTime(minute);
    expect(redirect).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + 4 * minute);
    emit('touchstart');
    expect(redirect).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'TEACHER'] as const)('giữ nguyên phiên %s khi đổi tài khoản lúc yêu cầu cũ chưa xong', async role => {
    saveLogin(student, tokens);
    watchStudentActivity(refresh, vi.fn());
    vi.advanceTimersByTime(2 * minute);
    emit('wheel');
    expect(refresh).toHaveBeenCalledOnce();
    clearSession();
    saveLogin({ ...student, role }, { ...tokens, accessToken: 'staff' });
    expect(watchStudentActivity(refresh, vi.fn())).toBeUndefined();
    await vi.advanceTimersByTimeAsync(30 * minute);
    expect(localStorage.getItem('token')).toBe('staff');
    expect(redirect).not.toHaveBeenCalled();
    const staff = { ...student, role };
    const token = generateAccessToken(staff);
    const refreshToken = generateRefreshToken(staff);
    vi.advanceTimersByTime(30 * minute);
    expect(verifyAccessToken(token).role).toBe(role);
    expect(verifyRefreshToken(refreshToken).role).toBe(role);
  });

  it('máy chủ từ chối cả hai mã hết hạn và mã làm mới cũ có hạn 7 ngày', async () => {
    const access = generateAccessToken(student);
    const refreshToken = generateRefreshToken(student);
    const legacy = jwt.sign(student, 'refresh-test', { expiresIn: '7d' });
    vi.advanceTimersByTime(3 * minute);
    expect(() => verifyAccessToken(access)).toThrow();
    expect(() => verifyRefreshToken(legacy)).toThrow();
    await expect(new AuthService().refresh(refreshToken)).rejects.toMatchObject({ statusCode: 401 });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('cấp lại cả hai mã theo thời điểm thao tác, không cộng thời gian chờ gửi', async () => {
    const token = generateRefreshToken(student);
    vi.advanceTimersByTime(2 * minute);
    const result = await new AuthService().refresh(token, 30_000);
    expect(result.idleTimeoutMs).toBe(3 * minute);
    vi.advanceTimersByTime(2 * minute);
    expect(verifyAccessToken(result.accessToken).role).toBe('STUDENT');
    expect(verifyRefreshToken(result.refreshToken!).role).toBe('STUDENT');
    vi.advanceTimersByTime(30_000);
    expect(() => verifyAccessToken(result.accessToken)).toThrow();
    expect(() => verifyRefreshToken(result.refreshToken!)).toThrow();
  });
});
