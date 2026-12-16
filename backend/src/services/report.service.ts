import { prisma } from '../lib/prisma';
import * as xlsx from 'xlsx';

export class ReportService {
  // Xuất danh sách sinh viên bị CẤM THI (hoặc có nguy cơ cao)
  async exportProhibitedStudentsExcel(classSectionId?: string) {
    const where: any = {
      isResolved: false,
      warningLevel: { in: ['RED', 'ORANGE', 'DROP_RISK'] },
    };
    if (classSectionId) where.classSectionId = classSectionId;

    const warnings = await prisma.earlyWarning.findMany({
      where,
      include: {
        student: true,
        classSection: {
          include: {
            course: true,
            teacher: true,
          },
        },
      },
      orderBy: [{ warningLevel: 'desc' }, { student: { studentCode: 'asc' } }],
    });

    const dataRows = warnings.map((w, index) => ({
      STT: index + 1,
      'Mã sinh viên': w.student.studentCode,
      'Họ và tên': w.student.fullName,
      'Lớp sinh hoạt': w.student.className,
      'Mã lớp học phần': w.classSection.sectionCode,
      'Tên môn học': w.classSection.course.name,
      'Giảng viên phụ trách': w.classSection.teacher.fullName,
      'Số buổi vắng': `${w.absentCount}/${w.totalSessions}`,
      'Phát hiện tại': `Tuần ${w.weekNumber}`,
      'Mức cảnh báo':
        w.warningLevel === 'RED'
          ? 'CẤM THI'
          : w.warningLevel === 'ORANGE'
          ? 'NGUY CƠ CAO'
          : 'NGUY CƠ BỎ HỌC',
      'Chi tiết lý do': w.reason,
    }));

    const worksheet = xlsx.utils.json_to_sheet(dataRows);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Danh sách cấm thi');

    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  // Xuất bảng ma trận điểm danh của một lớp học phần
  async exportClassAttendanceMatrixExcel(classSectionId: string) {
    const classSection = await prisma.classSection.findUnique({
      where: { id: classSectionId },
      include: {
        course: true,
        teacher: true,
        enrollments: {
          include: { student: true },
          orderBy: { student: { studentCode: 'asc' } },
        },
        sessions: {
          include: { records: true },
          orderBy: { sessionNumber: 'asc' },
        },
      },
    });

    if (!classSection) {
      throw new Error('Không tìm thấy lớp học phần.');
    }

    const dataRows = classSection.enrollments.map((enr, index) => {
      const row: any = {
        STT: index + 1,
        'Mã SV': enr.student.studentCode,
        'Họ và tên': enr.student.fullName,
        'Lớp sinh hoạt': enr.student.className,
      };

      let totalAbsent = 0;
      let totalLate = 0;

      for (let w = 1; w <= 15; w++) {
        const session = classSection.sessions.find((s) => s.sessionNumber === w);
        if (session && session.status === 'COMPLETED') {
          const rec = session.records.find((r) => r.studentId === enr.studentId);
          if (rec) {
            if (rec.status === 'PRESENT') row[`T${w}`] = '✓';
            else if (rec.status === 'LATE') {
              row[`T${w}`] = 'T';
              totalLate++;
            } else if (rec.status === 'EXCUSED_ABSENCE') row[`T${w}`] = 'P';
            else if (rec.status === 'UNEXCUSED_ABSENCE') {
              row[`T${w}`] = 'V';
              totalAbsent++;
            }
          } else {
            row[`T${w}`] = '-';
          }
        } else {
          row[`T${w}`] = '';
        }
      }

      row['Tổng vắng'] = totalAbsent;
      row['Tổng trễ'] = totalLate;
      row['Kết luận'] =
        enr.status === 'PROHIBITED_EXAM' || totalAbsent >= classSection.course.maxAbsentAllowed
          ? 'CẤM THI'
          : totalAbsent >= 2
          ? 'CẢNH BÁO'
          : 'ĐỦ ĐIỀU KIỆN';

      return row;
    });

    const worksheet = xlsx.utils.json_to_sheet(dataRows);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, `Điểm danh ${classSection.sectionCode}`);

    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  // Xuất file CSV có UTF-8 BOM
  async exportProhibitedStudentsCsv(classSectionId?: string) {
    const where: any = {
      isResolved: false,
      warningLevel: { in: ['RED', 'ORANGE', 'DROP_RISK'] },
    };
    if (classSectionId) where.classSectionId = classSectionId;

    const warnings = await prisma.earlyWarning.findMany({
      where,
      include: {
        student: true,
        classSection: { include: { course: true, teacher: true } },
      },
      orderBy: [{ warningLevel: 'desc' }, { student: { studentCode: 'asc' } }],
    });

    const headers = [
      'STT',
      'Mã SV',
      'Họ và tên',
      'Lớp SH',
      'Mã LHP',
      'Tên môn học',
      'Giảng viên',
      'Số buổi vắng',
      'Tuần phát hiện',
      'Tình trạng',
    ];

    const rows = warnings.map((w, index) => [
      index + 1,
      `"${w.student.studentCode}"`,
      `"${w.student.fullName}"`,
      `"${w.student.className}"`,
      `"${w.classSection.sectionCode}"`,
      `"${w.classSection.course.name}"`,
      `"${w.classSection.teacher.fullName}"`,
      `"${w.absentCount}/${w.totalSessions}"`,
      `"Tuần ${w.weekNumber}"`,
      `"${w.warningLevel === 'RED' ? 'CẤM THI' : 'NGUY CƠ CAO'}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    return '\uFEFF' + csvContent; // Thêm UTF-8 BOM để Excel hiển thị đúng tiếng Việt
  }
}
