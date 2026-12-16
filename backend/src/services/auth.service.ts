import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import {
  generateAccessToken,
  generateRefreshToken,
  STUDENT_IDLE_MS,
  verifyRefreshToken,
} from '../utils/jwt.utils';
import { AppError } from '../middleware/errorHandler';
import {
  LoginInput,
  ChangePasswordInput,
} from '../validators/auth.validator';

const BCRYPT_ROUNDS = 10;

export class AuthService {
  async login(input: LoginInput, ipAddress?: string) {
    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      include: {
        teacherProfile: { select: { id: true, teacherCode: true, fullName: true, title: true } },
        studentProfile: { select: { id: true, studentCode: true, fullName: true, className: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError('Email hoặc mật khẩu không chính xác.', 401, 'DANG_NHAP_THAT_BAI');
    }

    const passwordMatch = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatch) {
      throw new AppError('Email hoặc mật khẩu không chính xác.', 401, 'DANG_NHAP_THAT_BAI');
    }

    const payload = {
      id: user.id,
      email: user.email,
      role: user.role,
      teacherId: user.teacherProfile?.id,
      studentId: user.studentProfile?.id,
    };

    // Ghi nhật ký kiểm toán đăng nhập
    try {
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: 'LOGIN',
          entityType: 'User',
          entityId: user.id,
          ipAddress,
          details: { email: user.email, role: user.role },
        },
      });
    } catch {
      // Bỏ qua lỗi audit nếu có
    }

    const displayName = user.teacherProfile?.fullName || user.studentProfile?.fullName || user.fullName;

    return {
      accessToken: generateAccessToken(payload),
      refreshToken: generateRefreshToken(payload),
      ...(user.role === 'STUDENT' && { idleTimeoutMs: STUDENT_IDLE_MS }),
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        fullName: displayName,
        avatar: user.avatar,
        teacherId: user.teacherProfile?.id,
        studentId: user.studentProfile?.id,
        teacherProfile: user.teacherProfile,
        studentProfile: user.studentProfile,
      },
    };
  }

  async logout(userId: string) {
    try {
      await prisma.auditLog.create({
        data: {
          userId,
          action: 'LOGOUT',
          entityType: 'User',
          entityId: userId,
          details: { message: 'Đăng xuất thành công' },
        },
      });
    } catch {
      // Ignored
    }
  }

  async refresh(token: string, idleForMs = 0) {
    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      throw new AppError('Phiên đăng nhập đã hết hạn.', 401, 'SESSION_EXPIRED');
    }
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      include: {
        teacherProfile: { select: { id: true } },
        studentProfile: { select: { id: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError('Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.', 401, 'TAI_KHOAN_KHONG_HOP_LE');
    }

    const newPayload = {
      id: user.id,
      email: user.email,
      role: user.role,
      teacherId: user.teacherProfile?.id,
      studentId: user.studentProfile?.id,
    };
    if (user.role !== payload.role) {
      throw new AppError('Vai trò đã thay đổi. Vui lòng đăng nhập lại.', 401, 'ROLE_CHANGED');
    }
    if (user.role === 'STUDENT') {
      if (idleForMs >= STUDENT_IDLE_MS) {
        throw new AppError('Phiên sinh viên đã hết hạn.', 401, 'SESSION_EXPIRED');
      }
      return {
        accessToken: generateAccessToken(newPayload, idleForMs),
        refreshToken: generateRefreshToken(newPayload, idleForMs),
        idleTimeoutMs: STUDENT_IDLE_MS,
      };
    }
    const accessToken = generateAccessToken(newPayload);
    return { accessToken };
  }

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        avatar: true,
        role: true,
        isActive: true,
        createdAt: true,
        teacherProfile: {
          select: {
            id: true,
            teacherCode: true,
            fullName: true,
            title: true,
            phone: true,
            faculty: { select: { id: true, name: true, code: true } },
          },
        },
        studentProfile: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            className: true,
            major: true,
            academicYear: true,
            phone: true,
          },
        },
      },
    });

    if (!user) throw new AppError('Không tìm thấy thông tin tài khoản.', 404, 'KHONG_TIM_THAY');
    return user;
  }

  async changePassword(userId: string, input: ChangePasswordInput) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('Không tìm thấy tài khoản người dùng.', 404, 'KHONG_TIM_THAY');

    const match = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!match) {
      throw new AppError('Mật khẩu hiện tại không chính xác.', 400, 'MAT_KHAU_CU_SAI');
    }

    const newHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });
  }

  static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }
}
