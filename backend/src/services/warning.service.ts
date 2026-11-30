import { prisma } from '../lib/prisma';
import { WarningLevel, EnrollmentStatus } from '@prisma/client';

export class WarningService {
  /**
   * Thuật toán cốt lõi: Đánh giá và phát hiện cảnh báo học vụ
   * "Cảnh báo khi SV: nghỉ n lần tại thời điểm k của quá trình các tuần học"
   */
  async evaluateClassAttendance(classSectionId: string, currentWeek: number) {
    // 1. Lấy cấu hình quy tắc cảnh báo
    const config = await prisma.warningRuleConfig.findFirst() || {
      maxAbsentPercent: 20.0,
      consecutiveAbsentMax: 3,
      midtermCheckpointWeek: 7,
      midtermMaxAbsent: 2,
    };

    // 2. Lấy thông tin lớp và môn học
    const classSection = await prisma.classSection.findUnique({
      where: { id: classSectionId },
      include: {
        course: true,
        enrollments: {
          include: { student: true },
        },
        sessions: {
          where: {
            sessionNumber: { lte: currentWeek },
            status: { not: 'CANCELLED' },
          },
          include: {
            records: true,
          },
          orderBy: [{ sessionNumber: 'asc' }, { isMakeup: 'asc' }],
        },
      },
    });

    if (!classSection) return;

    const totalSessions = classSection.course.totalSessions; // 15
    const maxAbsentLimit = classSection.course.maxAbsentAllowed; // 3
    const maxExcusedAllowed = classSection.course.maxExcusedAllowed ?? 2; // 2 buổi nghỉ có phép không tính cấm thi

    // 3. Quét từng sinh viên trong lớp tính đến tuần k
    for (const enr of classSection.enrollments) {
      const studentId = enr.studentId;
      let unexcusedCount = 0;
      let excusedCount = 0;
      let consecutiveAbsences = 0;
      let maxConsecutive = 0;

      // Duyệt lịch sử từng tuần học (1 .. k)
      for (const session of classSection.sessions) {
        const record = session.records.find((r) => r.studentId === studentId);
        if (record && record.status === 'UNEXCUSED_ABSENCE') {
          unexcusedCount++;
          consecutiveAbsences++;
          if (consecutiveAbsences > maxConsecutive) {
            maxConsecutive = consecutiveAbsences;
          }
        } else if (record && record.status === 'EXCUSED_ABSENCE') {
          excusedCount++;
          consecutiveAbsences = 0;
        } else {
          consecutiveAbsences = 0;
        }
      }

      // Nghỉ có phép tối đa maxExcusedAllowed (2 buổi) không tính vào cấm thi; phần vượt quá mới tính
      const excessExcused = Math.max(0, excusedCount - maxExcusedAllowed);
      const effectiveAbsentCount = unexcusedCount + excessExcused;

      // 4. Kích hoạt mức cảnh báo thông minh:
      let level: WarningLevel | null = null;
      let reason = '';

      // Kịch bản 1: ĐÃ VƯỢT NGƯỠNG CHO PHÉP (n >= maxAbsentLimit = 3) -> RED (CẤM THI)
      if (effectiveAbsentCount >= maxAbsentLimit) {
        level = WarningLevel.RED;
        reason = `BỊ CẤM THI: Sinh viên đã vắng ${effectiveAbsentCount} buổi tính cấm thi (${unexcusedCount} không phép${excessExcused > 0 ? `, ${excessExcused} có phép vượt hạn mức` : ''}) tại tuần ${currentWeek}. Chuyển trạng thái cấm thi học phần.`;
        // Tự động cập nhật trạng thái Enrollment
        await prisma.enrollment.updateMany({
          where: { classSectionId, studentId },
          data: { status: EnrollmentStatus.PROHIBITED_EXAM, notes: `Cấm thi do vắng ${effectiveAbsentCount} buổi` },
        });
      }
      // Kịch bản 2: NGUY CƠ BỎ HỌC (Nghỉ liên tiếp >= 3 buổi) -> DROP_RISK
      else if (maxConsecutive >= config.consecutiveAbsentMax) {
        level = WarningLevel.DROP_RISK;
        reason = `BÁO ĐỘNG NGUY CƠ BỎ HỌC: Sinh viên nghỉ học liên tiếp ${maxConsecutive} tuần tính đến tuần ${currentWeek}. Cần liên hệ hỗ trợ khẩn cấp.`;
      }
      // Kịch bản 3: CẢNH BÁO SỚM NGUY CƠ CAO (Vắng n >= 2 trước hoặc tại mốc giữa kỳ k <= 7) -> ORANGE
      else if (effectiveAbsentCount >= config.midtermMaxAbsent && currentWeek <= config.midtermCheckpointWeek) {
        level = WarningLevel.ORANGE;
        reason = `CẢNH BÁO SỚM TUẦN ${currentWeek}: Sinh viên đã vắng ${effectiveAbsentCount} buổi (chỉ còn 1 buổi nữa là chạm ngưỡng cấm thi). Cần chấn chỉnh ngay.`;
      }
      // Kịch bản 4: NHẮC NHỞ NHẸ (Vắng 1 buổi) -> YELLOW
      else if (effectiveAbsentCount === 1) {
        level = WarningLevel.YELLOW;
        reason = `NHẮC NHỞ: Sinh viên đã có 1 buổi vắng không phép tại tuần ${currentWeek}.`;
      }

      // 5. Lưu hoặc cập nhật cảnh báo vào database
      if (level) {
        await prisma.earlyWarning.upsert({
          where: {
            studentId_classSectionId_weekNumber: {
              studentId,
              classSectionId,
              weekNumber: currentWeek,
            },
          },
          update: {
            absentCount: effectiveAbsentCount,
            totalSessions,
            warningLevel: level,
            reason,
            isResolved: false,
          },
          create: {
            studentId,
            classSectionId,
            weekNumber: currentWeek,
            absentCount: effectiveAbsentCount,
            totalSessions,
            warningLevel: level,
            reason,
          },
        });
      }
    }
  }

  // Lấy danh sách cảnh báo (hỗ trợ lọc theo lớp, mức độ, trạng thái)
  async getWarnings(filters: {
    classSectionId?: string;
    warningLevel?: WarningLevel;
    isResolved?: boolean;
    studentId?: string;
  }) {
    const where: any = {};
    if (filters.classSectionId) where.classSectionId = filters.classSectionId;
    if (filters.warningLevel) where.warningLevel = filters.warningLevel;
    if (filters.isResolved !== undefined) where.isResolved = filters.isResolved;
    if (filters.studentId) where.studentId = filters.studentId;

    return prisma.earlyWarning.findMany({
      where,
      include: {
        student: { select: { id: true, studentCode: true, fullName: true, className: true, email: true, phone: true } },
        classSection: {
          select: {
            id: true,
            sectionCode: true,
            room: true,
            course: { select: { id: true, code: true, name: true, totalSessions: true } },
            teacher: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: [
        { warningLevel: 'desc' },
        { weekNumber: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  // Đánh dấu đã xử lý cảnh báo (GV hoặc Cố vấn đã gặp SV nhắc nhở)
  async resolveWarning(warningId: string) {
    return prisma.earlyWarning.update({
      where: { id: warningId },
      data: { isResolved: true },
    });
  }

  // Thống kê nhanh tổng số cảnh báo
  async getWarningSummary() {
    const [yellow, orange, red, dropRisk, total] = await Promise.all([
      prisma.earlyWarning.count({ where: { warningLevel: WarningLevel.YELLOW, isResolved: false } }),
      prisma.earlyWarning.count({ where: { warningLevel: WarningLevel.ORANGE, isResolved: false } }),
      prisma.earlyWarning.count({ where: { warningLevel: WarningLevel.RED, isResolved: false } }),
      prisma.earlyWarning.count({ where: { warningLevel: WarningLevel.DROP_RISK, isResolved: false } }),
      prisma.earlyWarning.count({ where: { isResolved: false } }),
    ]);

    return {
      total,
      yellow,
      orange,
      red,
      dropRisk,
    };
  }
}
