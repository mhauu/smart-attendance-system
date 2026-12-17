import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { authenticate, rateLimitKey } from '../src/middleware/authenticate';
import { generateAccessToken } from '../src/utils/jwt.utils';

const findMany = vi.hoisted(() => {
  vi.stubEnv('JWT_SECRET', 'checkin-test-secret');
  return vi.fn();
});
vi.mock('../src/lib/prisma', () => ({ prisma: { user: { findMany } } }));

const token = (id: string, role: 'STUDENT' | 'TEACHER' = 'STUDENT') =>
  generateAccessToken({ id, role, email: id + '@example.org' });
const request = (jwt: string, path = '/checkin/student/submit') => ({
  ip: '192.0.2.1', path, method: 'POST', headers: { authorization: 'Bearer ' + jwt },
} as Request);

describe('Xác thực điểm danh theo lô', () => {
  beforeEach(() => vi.clearAllMocks());

  it('tách hạn mức của hai sinh viên cùng IP, vẫn giới hạn theo IP với mã sai và các API khác', () => {
    expect(rateLimitKey(request(token('a')))).toBe('student:a');
    expect(rateLimitKey(request(token('b')))).toBe('student:b');
    expect(rateLimitKey(request(token('a'), '/checkin/student/active'))).toBe('student:a');
    expect(rateLimitKey(request('invalid'))).toBe('ip:192.0.2.1');
    expect(rateLimitKey(request(token('a', 'TEACHER')))).toBe('ip:192.0.2.1');
    expect(rateLimitKey(request(token('a'), '/auth/login'))).toBe('ip:192.0.2.1');
  });

  it('đối chiếu đúng hồ sơ khi DB trả sai thứ tự và từ chối riêng tài khoản bị khóa', async () => {
    findMany.mockResolvedValue([
      { id: 'b', role: 'STUDENT', isActive: false, studentProfile: { id: 'sv2' } },
      { id: 'a', role: 'STUDENT', isActive: true, studentProfile: { id: 'sv1' } },
    ]);
    const requests = ['a', 'b', 'c'].map(id => request(token(id), '/student/submit'));
    const next = vi.fn();
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response;
    await Promise.all(requests.map(req => authenticate(req, res, next)));
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(requests[0].user?.studentId).toBe('sv1');
    expect(requests[1].user).toBeUndefined();
    expect(requests[2].user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledTimes(2);
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
