import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt.utils';
import { sendUnauthorized } from '../utils/response';
import { prisma } from '../lib/prisma';
import { batchByKey } from '../utils/request-batch';
import { AppError } from './errorHandler';

const fields = {
  id: true, email: true, role: true, isActive: true,
  teacherProfile: { select: { id: true } },
  studentProfile: { select: { id: true } },
} as const;

// Không cache quyền. Mỗi đợt quét vẫn kiểm tra trạng thái tài khoản trong DB.
const checkinUser = batchByKey(100, async (_key, ids: string[]) => {
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(ids)] } }, select: fields,
  });
  const byId = new Map(users.map(user => [user.id, user]));
  return ids.map(id => byId.get(id));
});

// Middleware giới hạn được gắn tại /api, trước khi tải hồ sơ. Sinh viên dùng
// chung Wi-Fi vẫn có hạn mức riêng. Không dùng ID do client tự khai trong body.
export function rateLimitKey(req: Request): string {
  const header = req.headers.authorization;
  if (/^\/checkin\/student\/(active|submit)\/?$/i.test(req.path) && header?.startsWith('Bearer ')) {
    try {
      const payload = verifyAccessToken(header.slice(7));
      if (payload.role === 'STUDENT' && payload.id) return 'student:' + payload.id;
    } catch {
      // Mã không hợp lệ vẫn chịu giới hạn theo IP và phải qua authenticate.
    }
  }
  return 'ip:' + (req.ip || req.socket.remoteAddress || 'unknown');
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    sendUnauthorized(res, 'Chưa cung cấp mã xác thực (Token). Vui lòng đăng nhập.');
    return;
  }
  let payload;
  try {
    payload = verifyAccessToken(authHeader.substring(7));
  } catch {
    sendUnauthorized(res, 'Phiên đăng nhập đã hết hạn hoặc mã xác thực không hợp lệ.');
    return;
  }

  try {
    // Xác minh tài khoản còn tồn tại và đang hoạt động
    const user = req.method === 'POST' && req.path === '/student/submit'
      ? await checkinUser('submit', payload.id)
      : await prisma.user.findUnique({ where: { id: payload.id }, select: fields });

    if (!user || !user.isActive) {
      sendUnauthorized(res, 'Tài khoản người dùng đã bị khóa hoặc không tồn tại.');
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      teacherId: user.teacherProfile?.id,
      studentId: user.studentProfile?.id,
    };

    next();
  } catch (err) {
    next(err instanceof AppError ? err :
      new AppError('Tạm thời không thể kiểm tra tài khoản. Vui lòng thử lại.', 503, 'AUTH_UNAVAILABLE'));
  }
}
