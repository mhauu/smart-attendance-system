import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';

const ACCESS_SECRET = process.env.JWT_SECRET!;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;
const ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
const idleMinutes = Number(process.env.STUDENT_IDLE_MINUTES || 3);
if (!Number.isInteger(idleMinutes) || idleMinutes < 1 || idleMinutes > 1440) {
  throw new Error('STUDENT_IDLE_MINUTES phải là số nguyên từ 1 đến 1440.');
}
export const STUDENT_IDLE_MS = idleMinutes * 60_000;

export interface JwtPayload {
  id: string;
  email: string;
  role: UserRole;
  teacherId?: string;
  studentId?: string;
}

// Cả hai token sinh viên cùng hết hạn theo thao tác cuối, kể cả khi gửi yêu cầu gia hạn trễ.
function sign(payload: JwtPayload, secret: string, expiresIn: string, idleForMs: number) {
  if (payload.role === 'STUDENT') {
    const remaining = STUDENT_IDLE_MS - idleForMs;
    if (remaining <= 0 || idleForMs < 0) throw new Error('Phiên sinh viên đã hết hạn.');
    return jwt.sign(payload, secret, { expiresIn: Math.ceil(remaining / 1000) });
  }
  return jwt.sign(payload, secret, { expiresIn } as jwt.SignOptions);
}

export const generateAccessToken = (payload: JwtPayload, idleForMs = 0): string =>
  sign(payload, ACCESS_SECRET, ACCESS_EXPIRES, idleForMs);

export const generateRefreshToken = (payload: JwtPayload, idleForMs = 0): string =>
  sign(payload, REFRESH_SECRET, REFRESH_EXPIRES, idleForMs);

function verify(token: string, secret: string) {
  const payload = jwt.verify(token, secret) as JwtPayload & { iat?: number };
  // Giới hạn cả refresh token cũ phát hành trước khi áp dụng chính sách này.
  if (payload.role === 'STUDENT' && (!payload.iat || Date.now() >= payload.iat * 1000 + STUDENT_IDLE_MS)) {
    throw new Error('Phiên sinh viên đã hết hạn.');
  }
  return payload;
}

export const verifyAccessToken = (token: string): JwtPayload => {
  try {
    return verify(token, ACCESS_SECRET);
  } catch {
    throw new Error('Invalid or expired access token');
  }
};

export const verifyRefreshToken = (token: string): JwtPayload => {
  try {
    return verify(token, REFRESH_SECRET);
  } catch {
    throw new Error('Invalid or expired refresh token');
  }
};
