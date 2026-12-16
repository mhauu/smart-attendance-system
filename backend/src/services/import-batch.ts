import { randomUUID } from 'crypto';
import { Prisma, Semester, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { loginSchema } from '../validators/auth.validator';
import type { ParsedClassRow, ParsedStudentRow } from './import.service';

type Tx = Prisma.TransactionClient;
type Row = ParsedClassRow | ParsedStudentRow;
type Stats = ReturnType<typeof newStats>;

export function newStats() {
  return {
    createdTeacherAccounts: 0, createdStudentAccounts: 0,
    upsertedCourses: 0, upsertedClassSections: 0, createdSessions: 0, createdEnrollments: 0,
    skippedRows: 0, warningCount: 0, warnings: [] as string[],
    defaultPasswords: { teacher: 'Teacher@123', student: 'Student@123' },
  };
}

function warn(stats: Stats, row: Row, message: string) {
  stats.warningCount++;
  if (stats.warnings.length >= 100) return;
  const label = 'teacherCode' in row ? `1 - Dòng ${row.rowNumber} (${row.teacherCode})` :
    `2 - Dòng ${row.rowNumber} (${row.studentCode})`;
  stats.warnings.push(`Sheet ${label}: ${message}`);
}

// Tra cứu theo cả mã và email, kể cả các hồ sơ vừa lập trong cùng lô.
async function profiles<T extends Row>(
  tx: Tx, rows: T[], role: 'TEACHER' | 'STUDENT', passwordHash: string, stats: Stats
) {
  const teachers = role === UserRole.TEACHER;
  const label = teachers ? 'giảng viên' : 'sinh viên';
  const input = rows.map(row => 'teacherCode' in row
    ? { row, code: row.teacherCode, email: row.teacherEmail, fullName: row.teacherName }
    : { row, code: row.studentCode, email: row.email, fullName: row.fullName });
  const codes = [...new Set(input.map(x => x.code))];
  const emails = [...new Set(input.map(x => x.email))];
  const select = { id: true, email: true, userId: true, fullName: true } as const;
  const known = teachers
    ? (await tx.teacher.findMany({
        where: { OR: [{ teacherCode: { in: codes } }, { email: { in: emails } }] },
        select: { ...select, teacherCode: true },
      })).map(p => ({ ...p, code: p.teacherCode }))
    : (await tx.student.findMany({
        where: { OR: [{ studentCode: { in: codes } }, { email: { in: emails } }] },
        select: { ...select, studentCode: true },
      })).map(p => ({ ...p, code: p.studentCode }));

  type Profile = { code: string; id: string; userId: string | null; email: string; fullName: string };
  const byCode = new Map<string, Profile>(known.map(p => [p.code, p]));
  const emailOwner = new Map(known.map(p => [p.email.trim().toLowerCase(), p.code]));
  const missing = input.filter(x => !byCode.get(x.code)?.userId);
  const accountEmails = new Set(missing.map(x => (byCode.get(x.code)?.email ?? x.email).trim().toLowerCase()));
  const users = accountEmails.size ? await tx.user.findMany({
    where: { email: { in: [...accountEmails] } },
    select: { id: true, email: true, role: true, studentProfile: { select: { id: true } }, teacherProfile: { select: { id: true } } },
  }) : [];
  const byEmail = new Map(users.map(u => [u.email, u]));
  const accounts: Prisma.UserCreateManyInput[] = [];
  const newTeachers: Prisma.TeacherCreateManyInput[] = [];
  const newStudents: Prisma.StudentCreateManyInput[] = [];
  const links: { id: string; user_id: string }[] = [];
  const accepted: { row: T; id: string; existing: boolean }[] = [];
  const existingIds = new Set(known.map(p => p.id));

  for (const { row, code, email: inputEmail, fullName: inputName } of input) {
    const profile = byCode.get(code);
    const email = (profile?.email ?? inputEmail).trim().toLowerCase();
    const fullName = profile?.fullName ?? inputName;
    if (emailOwner.has(inputEmail) && emailOwner.get(inputEmail) !== code) {
      warn(stats, row, `Bỏ qua vì email ${inputEmail} thuộc về mã ${label} khác.`);
      continue;
    }
    if (profile?.userId) {
      accepted.push({ row, id: profile.id, existing: existingIds.has(profile.id) });
      continue;
    }
    if (!loginSchema.shape.email.safeParse(email).success) {
      warn(stats, row, 'Bỏ qua vì email trong hồ sơ không hợp lệ.');
      continue;
    }
    const user = byEmail.get(email);
    if (user && (user.role !== role || user.studentProfile || user.teacherProfile)) {
      warn(stats, row, `Bỏ qua vì tài khoản ${email} đã thuộc hồ sơ khác hoặc sai vai trò.`);
      continue;
    }
    if (email !== inputEmail) warn(stats, row, `Dùng email ${email} đã lưu trong hồ sơ để đăng nhập.`);
    const userId = user?.id ?? randomUUID();
    if (!user) accounts.push({ id: userId, role, fullName, email, passwordHash });
    const id = profile?.id ?? randomUUID();
    if (profile) {
      links.push({ id, user_id: userId });
    } else if ('teacherCode' in row) {
      newTeachers.push({ id, teacherCode: code, email, fullName, userId });
    } else {
      const { className, major, academicYear } = row;
      newStudents.push({ id, studentCode: code, email, fullName, userId, className, major, academicYear });
    }
    byCode.set(code, { id, code, email, fullName, userId });
    emailOwner.set(email, code);
    accepted.push({ row, id, existing: !!profile });
  }

  if (accounts.length) await tx.user.createMany({ data: accounts });
  if (newTeachers.length) await tx.teacher.createMany({ data: newTeachers });
  if (newStudents.length) await tx.student.createMany({ data: newStudents });
  if (links.length) {
    const table = teachers ? Prisma.sql`"teachers"` : Prisma.sql`"students"`;
    const changed = await tx.$executeRaw`
      UPDATE ${table} AS p SET user_id = l.user_id, updated_at = CURRENT_TIMESTAMP
      FROM jsonb_to_recordset(${JSON.stringify(links)}::jsonb) AS l(id text, user_id text)
      WHERE p.id = l.id AND p.user_id IS NULL`;
    if (changed !== links.length) throw new Error('Profile links changed during import');
  }
  stats.skippedRows += rows.length - accepted.length;
  if (teachers) stats.createdTeacherAccounts += accounts.length;
  else stats.createdStudentAccounts += accounts.length;
  return accepted;
}

export async function importClasses(
  tx: Tx, rows: ParsedClassRow[], hash: string, semester: Semester, stats: Stats
) {
  const accepted = await profiles(tx, rows, 'TEACHER', hash, stats);
  if (!accepted.length) return;
  // PostgreSQL không cho phép một UPSERT cập nhật cùng khóa hai lần.
  const courses = new Map(accepted.map(({ row }) => [row.courseCode, {
    code: row.courseCode, name: row.courseName, credits: row.credits,
  }]));
  const sections = new Map(accepted.map(({ row, id }) => [row.sectionCode, {
    id: randomUUID(), section_code: row.sectionCode, course_code: row.courseCode,
    teacher_id: id, room: row.room, day_of_week: row.dayOfWeek,
    start_period: row.startPeriod, end_period: row.endPeriod, max_students: row.maxStudents,
  }]));
  await tx.$executeRaw`
    INSERT INTO courses (id, code, name, credits, updated_at)
    SELECT gen_random_uuid()::text, code, name, credits, CURRENT_TIMESTAMP
    FROM jsonb_to_recordset(${JSON.stringify([...courses.values()])}::jsonb) AS c(code text, name text, credits int)
    ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, credits = EXCLUDED.credits, updated_at = CURRENT_TIMESTAMP`;

  const saved = await tx.$queryRaw<{ id: string; section_code: string }[]>`
    INSERT INTO class_sections (id, section_code, course_id, semester_id, teacher_id, room,
      day_of_week, start_period, end_period, max_students, updated_at)
    SELECT s.id, s.section_code, c.id, ${semester.id}, s.teacher_id, s.room,
      s.day_of_week, s.start_period, s.end_period, s.max_students, CURRENT_TIMESTAMP
    FROM jsonb_to_recordset(${JSON.stringify([...sections.values()])}::jsonb)
      AS s(id text, section_code text, course_code text, teacher_id text, room text,
        day_of_week int, start_period int, end_period int, max_students int)
    JOIN courses c ON c.code = s.course_code
    ON CONFLICT (section_code) DO UPDATE SET
      course_id = EXCLUDED.course_id, semester_id = EXCLUDED.semester_id, teacher_id = EXCLUDED.teacher_id,
      room = EXCLUDED.room, day_of_week = EXCLUDED.day_of_week, start_period = EXCLUDED.start_period,
      end_period = EXCLUDED.end_period, max_students = EXCLUDED.max_students, updated_at = CURRENT_TIMESTAMP
    RETURNING id, section_code`;
  stats.upsertedCourses += courses.size;
  stats.upsertedClassSections += saved.length;
  const sessions: Prisma.AttendanceSessionCreateManyInput[] = [];
  for (const { id, section_code } of saved) {
    const section = sections.get(section_code)!;
    if (id !== section.id) continue; // Lớp cũ giữ nguyên lịch.
    const name = courses.get(section.course_code)!.name;
    for (let i = 0; i < 15; i++) {
      sessions.push({
        classSectionId: id, sessionNumber: i + 1,
        sessionDate: new Date(semester.startDate.getTime() + i * 604800000),
        topic: `Tuần ${i + 1} - ${name}`,
      });
    }
  }
  if (sessions.length) stats.createdSessions += (await tx.attendanceSession.createMany({ data: sessions })).count;
}

export async function loadSections(semesterId: string) {
  const sections = await prisma.classSection.findMany({
    where: { semesterId },
    select: {
      id: true, sectionCode: true, maxStudents: true,
      course: { select: { code: true } }, _count: { select: { enrollments: true } },
    },
    orderBy: { sectionCode: 'asc' },
  });
  const byCode = new Map(sections.map(s => [s.sectionCode.toUpperCase(), s]));
  const byCourse = new Map<string, typeof sections>();
  for (const s of sections) {
    const code = s.course.code.toUpperCase();
    if (!byCourse.has(code)) byCourse.set(code, []);
    byCourse.get(code)!.push(s);
  }
  return { semesterId, byCode, byCourse };
}

export async function importStudents(
  tx: Tx, rows: ParsedStudentRow[], hash: string, sections: Awaited<ReturnType<typeof loadSections>>, stats: Stats
) {
  const accepted = await profiles(tx, rows, 'STUDENT', hash, stats);
  if (!accepted.length) return;
  const existingIds = new Set(accepted.filter(p => p.existing).map(p => p.id));
  const enrolled = existingIds.size ? await tx.enrollment.findMany({
    where: { studentId: { in: [...existingIds] }, classSection: { semesterId: sections.semesterId } },
    select: { studentId: true, classSectionId: true },
  }) : [];
  const seen = new Set(enrolled.map(e => `${e.studentId}:${e.classSectionId}`));
  const data: Prisma.EnrollmentCreateManyInput[] = [];
  for (const { id, row } of accepted) {
    for (const code of row.courseCodes) {
      let target = sections.byCode.get(code);
      if (!target) {
        const choices = sections.byCourse.get(code) ?? [];
        // Nhập lại mã môn không được xếp cùng sinh viên sang nhóm khác.
        if (choices.some(s => seen.has(`${id}:${s.id}`))) continue;
        const available = choices.filter(s => s._count.enrollments < s.maxStudents);
        const pool = available.length ? available : choices;
        for (const s of pool) {
          if (!target || s._count.enrollments < target._count.enrollments) target = s;
        }
      }
      if (!target) {
        warn(stats, row, `Không tìm thấy lớp học phần cho mã "${code}".`);
        continue;
      }
      const key = `${id}:${target.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      data.push({ studentId: id, classSectionId: target.id });
      target._count.enrollments++;
    }
  }
  if (data.length) stats.createdEnrollments += (await tx.enrollment.createMany({ data, skipDuplicates: true })).count;
}
