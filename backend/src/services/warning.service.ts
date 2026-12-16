import { prisma } from '../lib/prisma';
import { WarningLevel, EnrollmentStatus, Prisma } from '@prisma/client';
import { assessAttendance, examStatusChange } from './attendance-rules';

const AUTO_RESOLVED = '[Tự gỡ sau khi cập nhật điểm danh] ';

export class WarningService {
  async evaluateClassAttendance(
    classSectionId: string, fromWeek: number, tx: Prisma.TransactionClient, studentIds?: string[]
  ) {
    if (studentIds?.length === 0) return;
    // Tuần khác nhau có thể được sửa đồng thời. Khóa theo cùng thứ tự trước khi đọc lịch sử.
    const enrollments = await tx.$queryRaw<{
      id: string; studentId: string; status: EnrollmentStatus; notes: string | null;
    }[]>`
      SELECT id, student_id AS "studentId", status, notes FROM enrollments
      WHERE class_section_id = ${classSectionId}
        ${studentIds ? Prisma.sql`AND student_id IN (${Prisma.join(studentIds)})` : Prisma.empty}
      ORDER BY student_id FOR UPDATE
    `;
    const config = await tx.warningRuleConfig.findFirst() ?? {
      consecutiveAbsentMax: 3, midtermCheckpointWeek: 7, midtermMaxAbsent: 2,
    };
    const students = studentIds ? { studentId: { in: studentIds } } : {};
    const section = await tx.classSection.findUniqueOrThrow({
      where: { id: classSectionId },
      select: {
        course: { select: { totalSessions: true, maxAbsentAllowed: true, maxExcusedAllowed: true } },
        sessions: {
          where: { status: { not: 'CANCELLED' } },
          orderBy: [{ sessionNumber: 'asc' }, { isMakeup: 'asc' }],
          select: {
            sessionNumber: true, status: true,
            records: { where: students, select: { studentId: true, status: true } },
          },
        },
        earlyWarnings: {
          where: { ...students, weekNumber: { gte: fromWeek } },
          select: { id: true, studentId: true, weekNumber: true, warningLevel: true,
            absentCount: true, totalSessions: true, reason: true, isResolved: true },
        },
      },
    });
    const lessons = section.sessions.map(s => ({
      week: s.sessionNumber, completed: s.status === 'COMPLETED',
      records: new Map(s.records.map(r => [r.studentId, r.status])),
    }));
    const existing = new Map<string, Map<number, typeof section.earlyWarnings[number]>>();
    for (const warning of section.earlyWarnings) {
      if (!existing.has(warning.studentId)) existing.set(warning.studentId, new Map());
      existing.get(warning.studentId)!.set(warning.weekNumber, warning);
    }

    const resolved: string[] = [];
    const warnings: { student: string; week: number; level: WarningLevel; count: number; reason: string }[] = [];
    const changes: { id: string; status: EnrollmentStatus; notes: string | null }[] = [];
    for (const enrollment of enrollments) {
      const { studentId } = enrollment;
      const result = assessAttendance(studentId, lessons, section.course, config, fromWeek);
      const previous = existing.get(studentId);
      let hadRed = false;
      for (const old of previous?.values() ?? []) {
        if (old.warningLevel === 'RED' && !old.reason.startsWith(AUTO_RESOLVED)) hadRed = true;
        if (!result.warnings.has(old.weekNumber) && !old.isResolved) resolved.push(old.id);
      }
      for (const [week, warning] of result.warnings) {
        const old = previous?.get(week);
        // Giữ quyết định đã xử lý của giảng viên nếu mức và số buổi không đổi.
        if (old && old.warningLevel === warning.level && old.absentCount === warning.count &&
          !old.reason.startsWith(AUTO_RESOLVED) &&
          (old.isResolved || (old.reason === warning.reason && old.totalSessions === section.course.totalSessions))) continue;
        warnings.push({ student: studentId, week, ...warning });
      }
      const change = examStatusChange(enrollment, result.count, section.course.maxAbsentAllowed, hadRed);
      if (change) changes.push({ id: enrollment.id, ...change });
    }

    if (resolved.length) {
      await tx.$executeRaw`
        UPDATE early_warnings SET is_resolved = true, updated_at = CURRENT_TIMESTAMP,
          reason = ${AUTO_RESOLVED} || reason
        WHERE id IN (${Prisma.join(resolved)}) AND NOT is_resolved
      `;
    }
    if (warnings.length) {
      await tx.$executeRaw`
        INSERT INTO early_warnings (id, student_id, class_section_id, week_number, absent_count,
          total_sessions, warning_level, reason, updated_at)
        SELECT gen_random_uuid()::text, student, ${classSectionId}, week, count,
          ${section.course.totalSessions}, level::"WarningLevel", reason, CURRENT_TIMESTAMP
        FROM jsonb_to_recordset(${JSON.stringify(warnings)}::jsonb)
          AS w(student text, week int, count int, level text, reason text)
        ON CONFLICT (student_id, class_section_id, week_number) DO UPDATE SET
          absent_count = EXCLUDED.absent_count, total_sessions = EXCLUDED.total_sessions,
          warning_level = EXCLUDED.warning_level, reason = EXCLUDED.reason,
          is_resolved = false, updated_at = CURRENT_TIMESTAMP
      `;
    }
    if (changes.length) {
      await tx.$executeRaw`
        UPDATE enrollments AS e SET status = c.status::"EnrollmentStatus", notes = c.notes
        FROM jsonb_to_recordset(${JSON.stringify(changes)}::jsonb) AS c(id text, status text, notes text)
        WHERE e.id = c.id
      `;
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
