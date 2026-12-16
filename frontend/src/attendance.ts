import type { AttendanceStatus, EnrollmentStatus, Student } from './types';

export type AttendanceRow = {
  student: Student;
  status: AttendanceStatus;
  note: string | null;
  markedAt: string | null;
  enrollmentStatus: EnrollmentStatus;
};

export function attendanceNote(status: AttendanceStatus, note: string | null) {
  if ((status === 'PRESENT' || status === 'LATE') && note === 'Không điểm danh trong phiên QR/OTP') {
    return '';
  }
  return note ?? '';
}

export function changedRecords(rows: AttendanceRow[], saved: Map<string, AttendanceRow>) {
  return rows.flatMap(row => {
    const studentId = row.student.id;
    const old = saved.get(studentId);
    const note = attendanceNote(row.status, row.note);
    if (old && old.status === row.status && attendanceNote(old.status, old.note) === note) return [];
    return [{ studentId, status: row.status, note }];
  });
}

export function notifyWarningsChanged() {
  window.dispatchEvent(new Event('warnings-changed'));
}
