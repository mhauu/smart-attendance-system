import { prisma } from '../lib/prisma';
import { AttendanceStatus, SessionStatus } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';
import { WarningService } from './warning.service';

import { z } from 'zod';
import { ATTENDANCE_TRANSACTION, QR_ABSENCE_NOTE } from './attendance-rules';

const batchSchema = z.array(z.object({
  studentId: z.string().min(1),
  status: z.nativeEnum(AttendanceStatus),
  note: z.string().nullish(),
})).nonempty();
type AttendanceInput = z.infer<typeof batchSchema>[number];

const warningService = new WarningService();

export class AttendanceService {
  // Lấy dữ liệu điểm danh của một buổi học (Tuần k)
  async getSessionAttendance(sessionId: string) {
    const session = await prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: {
        classSection: {
          include: {
            course: true,
            teacher: true,
            enrollments: {
              include: {
                student: true,
              },
              orderBy: { student: { studentCode: 'asc' } },
            },
          },
        },
        records: true,
      },
    });

    if (!session) {
      throw new AppError('Không tìm thấy buổi học.', 404, 'NOT_FOUND');
    }

    // Ghép danh sách sinh viên ghi danh với bản ghi điểm danh hiện có
    const byStudent = new Map(session.records.map(record => [record.studentId, record]));
    const studentRecords = session.classSection.enrollments.map((enr) => {
      const record = byStudent.get(enr.studentId);
      return {
        student: enr.student,
        enrollmentStatus: enr.status,
        status: record ? record.status : AttendanceStatus.PRESENT, // Mặc định có mặt
        note: record ? record.note : '',
        markedAt: record ? record.markedAt : null,
      };
    });

    return {
      session: {
        id: session.id,
        sessionNumber: session.sessionNumber,
        sessionDate: session.sessionDate,
        topic: session.topic,
        status: session.status,
        classSection: {
          id: session.classSection.id,
          sectionCode: session.classSection.sectionCode,
          courseName: session.classSection.course.name,
          courseCode: session.classSection.course.code,
          room: session.classSection.room,
          teacherName: session.classSection.teacher.fullName,
        },
      },
      students: studentRecords,
    };
  }

  async saveBatchAttendance(sessionId: string, records: AttendanceInput[]) {
    const { session, changedCount } = await this.saveRecords(sessionId, records, true);
    return {
      success: true,
      changedCount,
      message: `Đã lưu điểm danh tuần ${session.sessionNumber} cho ${changedCount} sinh viên.`,
    };
  }

  async updateSingleAttendance(
    sessionId: string, studentId: string, status: AttendanceStatus, note?: string
  ) {
    const { record } = await this.saveRecords(sessionId, [{ studentId, status, note }], false);
    return record;
  }

  private async saveRecords(sessionId: string, inputs: AttendanceInput[], complete: boolean) {
    const records = batchSchema.parse(inputs);
    const studentIds = records.map(item => item.studentId);
    if (new Set(studentIds).size !== records.length) {
      throw new AppError('Danh sách điểm danh có sinh viên trùng lặp.', 400, 'DUPLICATE_STUDENT');
    }

    return prisma.$transaction(async tx => {
      const session = await tx.attendanceSession.findUnique({
        where: { id: sessionId },
        select: { classSectionId: true, sessionNumber: true, status: true },
      });
      if (!session) throw new AppError('Không tìm thấy buổi học.', 404, 'NOT_FOUND');
      if (session.status === 'CANCELLED') {
        throw new AppError('Không thể điểm danh buổi học đã hủy.', 409, 'SESSION_CANCELLED');
      }
      const enrolled = await tx.enrollment.count({
        where: { classSectionId: session.classSectionId, studentId: { in: studentIds } },
      });
      if (enrolled !== records.length) {
        throw new AppError('Có sinh viên không thuộc lớp học phần này.', 400, 'NOT_ENROLLED');
      }

      // Không gửi ghi chú nghĩa là giữ nguyên. Chuỗi rỗng hoặc null là yêu cầu xóa.
      const rows = records.map(r => ({ ...r, keepNote: r.note === undefined }));
      const changed = await tx.$queryRaw<{ studentId: string }[]>`
        WITH incoming AS (
          SELECT r."studentId", r.status::"AttendanceStatus" AS status,
            CASE WHEN r."keepNote" THEN old.note ELSE NULLIF(r.note, '') END AS note
          FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
            AS r("studentId" text, status text, note text, "keepNote" boolean)
          LEFT JOIN attendance_records old
            ON old.session_id = ${sessionId} AND old.student_id = r."studentId"
        )
        INSERT INTO attendance_records AS a (id, session_id, student_id, status, note, marked_at)
        SELECT gen_random_uuid()::text, ${sessionId}, "studentId", status,
          CASE WHEN status IN ('PRESENT', 'LATE') AND note = ${QR_ABSENCE_NOTE}
            THEN NULL ELSE note END, CURRENT_TIMESTAMP
        FROM incoming ORDER BY "studentId"
        ON CONFLICT (session_id, student_id) DO UPDATE SET
          status = EXCLUDED.status, note = EXCLUDED.note, marked_at = EXCLUDED.marked_at
        WHERE a.status IS DISTINCT FROM EXCLUDED.status OR a.note IS DISTINCT FROM EXCLUDED.note
        RETURNING student_id AS "studentId"
      `;
      if (complete && session.status !== SessionStatus.COMPLETED) {
        await tx.attendanceSession.update({
          where: { id: sessionId }, data: { status: SessionStatus.COMPLETED },
        });
      }
      if (changed.length) {
        await warningService.evaluateClassAttendance(
          session.classSectionId, session.sessionNumber, tx, changed.map(r => r.studentId)
        );
      }
      const record = complete ? undefined : await tx.attendanceRecord.findUniqueOrThrow({
        where: { sessionId_studentId: { sessionId, studentId: studentIds[0] } },
      });
      return { session, changedCount: changed.length, record };
    }, ATTENDANCE_TRANSACTION);
  }
}
