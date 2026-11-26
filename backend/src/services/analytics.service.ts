import { prisma } from '../lib/prisma';
import { AttendanceStatus } from '@prisma/client';

export class AnalyticsService {
  // 1. Tổng quan KPI Học vụ & Chuyên cần
  async getOverviewKpis() {
    const [
      totalStudents,
      totalTeachers,
      totalClasses,
      totalCourses,
      totalRecords,
      presentRecords,
      lateRecords,
      absentRecords,
      excusedRecords,
      atRiskCount,
      prohibitedCount,
    ] = await Promise.all([
      prisma.student.count(),
      prisma.teacher.count(),
      prisma.classSection.count(),
      prisma.course.count(),
      prisma.attendanceRecord.count(),
      prisma.attendanceRecord.count({ where: { status: AttendanceStatus.PRESENT } }),
      prisma.attendanceRecord.count({ where: { status: AttendanceStatus.LATE } }),
      prisma.attendanceRecord.count({ where: { status: AttendanceStatus.UNEXCUSED_ABSENCE } }),
      prisma.attendanceRecord.count({ where: { status: AttendanceStatus.EXCUSED_ABSENCE } }),
      prisma.earlyWarning.count({ where: { warningLevel: 'ORANGE', isResolved: false } }),
      prisma.earlyWarning.count({ where: { warningLevel: 'RED', isResolved: false } }),
    ]);

    const attendanceRate = totalRecords > 0
      ? Number((((presentRecords + lateRecords) / totalRecords) * 100).toFixed(1))
      : 100;

    const absentRate = totalRecords > 0
      ? Number(((absentRecords / totalRecords) * 100).toFixed(1))
      : 0;

    const lateRate = totalRecords > 0
      ? Number(((lateRecords / totalRecords) * 100).toFixed(1))
      : 0;

    return {
      totalStudents,
      totalTeachers,
      totalClasses,
      totalCourses,
      attendanceRate,
      absentRate,
      lateRate,
      atRiskCount,
      prohibitedCount,
      totalRecords,
    };
  }

  // 2. Phân tích: MÔN HỌC CÓ VẤN ĐỀ (Problematic Courses)
  async getProblematicCourses() {
    const courses = await prisma.course.findMany({
      include: {
        classSections: {
          include: {
            sessions: {
              where: { status: 'COMPLETED' },
              include: { records: true },
            },
            earlyWarnings: {
              where: { warningLevel: 'RED' },
            },
            enrollments: true,
          },
        },
      },
    });

    const result = courses.map((course) => {
      let totalRecords = 0;
      let presentCount = 0;
      let lateCount = 0;
      let absentCount = 0;
      let totalEnrollments = 0;
      let totalProhibited = 0;

      for (const section of course.classSections) {
        totalEnrollments += section.enrollments.length;
        totalProhibited += section.earlyWarnings.length;

        for (const session of section.sessions) {
          for (const rec of session.records) {
            totalRecords++;
            if (rec.status === AttendanceStatus.PRESENT) presentCount++;
            else if (rec.status === AttendanceStatus.LATE) lateCount++;
            else if (rec.status === AttendanceStatus.UNEXCUSED_ABSENCE) absentCount++;
          }
        }
      }

      const absentRate = totalRecords > 0 ? Number(((absentCount / totalRecords) * 100).toFixed(1)) : 0;
      const lateRate = totalRecords > 0 ? Number(((lateCount / totalRecords) * 100).toFixed(1)) : 0;
      const attendanceRate = totalRecords > 0 ? Number((((presentCount + lateCount) / totalRecords) * 100).toFixed(1)) : 100;

      // Đánh giá mức độ cảnh báo của môn học
      let status = 'TỐT';
      let issueTag = 'Bình thường';
      let recommendation = 'Duy trì phương pháp giảng dạy hiện tại.';

      if (absentRate >= 15 || totalProhibited >= 2) {
        status = 'CẢNH BÁO CAO';
        issueTag = 'Tỷ lệ vắng & cấm thi cao bất thường';
        recommendation = 'Môn học có độ khó cao hoặc bài tập quá tải. Khoa cần rà soát đề cương hoặc điều chỉnh ca học.';
      } else if (absentRate >= 10 || lateRate >= 15) {
        status = 'CẦN CHÚ Ý';
        issueTag = 'Tỷ lệ đi trễ & vắng rải rác';
        recommendation = 'Nhắc nhở giảng viên điểm danh chặt chẽ đầu giờ và kiểm tra ca học.';
      }

      return {
        courseId: course.id,
        code: course.code,
        name: course.name,
        credits: course.credits,
        totalClasses: course.classSections.length,
        totalEnrollments,
        totalProhibited,
        attendanceRate,
        absentRate,
        lateRate,
        status,
        issueTag,
        recommendation,
      };
    });

    // Sắp xếp môn học có tỷ lệ vắng cao nhất lên đầu
    return result.sort((a, b) => b.absentRate - a.absentRate);
  }

  // 3. Phân tích: GIẢNG VIÊN & LỚP HỌC CÓ VẤN ĐỀ (Problematic Teachers & Classes)
  async getProblematicTeachersAndClasses() {
    const classSections = await prisma.classSection.findMany({
      include: {
        course: true,
        teacher: true,
        sessions: {
          where: { status: 'COMPLETED' },
          include: { records: true },
          orderBy: { sessionNumber: 'asc' },
        },
        enrollments: true,
        earlyWarnings: true,
      },
    });

    const result = classSections.map((section) => {
      let totalRecords = 0;
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;

      // Phân tích diễn biến giữa nửa đầu (tuần 1-5) và nửa sau (tuần 6-10)
      let earlyAbsentCount = 0;
      let lateAbsentCount = 0;

      for (const s of section.sessions) {
        for (const r of s.records) {
          totalRecords++;
          if (r.status === AttendanceStatus.PRESENT) presentCount++;
          else if (r.status === AttendanceStatus.LATE) lateCount++;
          else if (r.status === AttendanceStatus.UNEXCUSED_ABSENCE) {
            absentCount++;
            if (s.sessionNumber <= 5) earlyAbsentCount++;
            else lateAbsentCount++;
          }
        }
      }

      const absentRate = totalRecords > 0 ? Number(((absentCount / totalRecords) * 100).toFixed(1)) : 0;
      const attendanceRate = totalRecords > 0 ? Number((((presentCount + lateCount) / totalRecords) * 100).toFixed(1)) : 100;
      const prohibitedCount = section.earlyWarnings.filter((w) => w.warningLevel === 'RED').length;
      const atRiskCount = section.earlyWarnings.filter((w) => w.warningLevel === 'ORANGE').length;

      // Phát hiện xu hướng bỏ học sau giữa kỳ (Midterm drop-off)
      const hasMidtermDropOff = lateAbsentCount > earlyAbsentCount * 1.8 && lateAbsentCount >= 5;

      let diagnosis = 'Lớp học ổn định, chuyên cần tốt.';
      let issueLevel = 'NORMAL';

      if (absentRate >= 18 || prohibitedCount >= 2) {
        issueLevel = 'HIGH';
        diagnosis = `Lớp có tỷ lệ vắng báo động (${absentRate}%), có ${prohibitedCount} SV cấm thi.`;
      } else if (hasMidtermDropOff) {
        issueLevel = 'WARNING';
        diagnosis = 'Tỷ lệ vắng tăng đột biến từ tuần 6 trở đi (sinh viên chán nản hoặc bỏ môn sau giữa kỳ).';
      }

      return {
        classSectionId: section.id,
        sectionCode: section.sectionCode,
        courseName: section.course.name,
        courseCode: section.course.code,
        teacherName: section.teacher.fullName,
        teacherCode: section.teacher.teacherCode,
        room: section.room,
        dayOfWeek: section.dayOfWeek,
        startPeriod: section.startPeriod,
        totalStudents: section.enrollments.length,
        attendanceRate,
        absentRate,
        prohibitedCount,
        atRiskCount,
        hasMidtermDropOff,
        issueLevel,
        diagnosis,
      };
    });

    return result.sort((a, b) => b.absentRate - a.absentRate);
  }

  // 4. Xu thế chuyên cần theo từng Tuần học (Tuần 1 đến Tuần 15)
  async getAttendanceTrendOverWeeks() {
    const sessions = await prisma.attendanceSession.findMany({
      where: { status: 'COMPLETED' },
      include: { records: true },
      orderBy: { sessionNumber: 'asc' },
    });

    const weeklyMap: Record<number, { present: number; late: number; absent: number; excused: number; total: number }> = {};

    for (const session of sessions) {
      const week = session.sessionNumber;
      if (!weeklyMap[week]) {
        weeklyMap[week] = { present: 0, late: 0, absent: 0, excused: 0, total: 0 };
      }

      for (const rec of session.records) {
        weeklyMap[week].total++;
        if (rec.status === AttendanceStatus.PRESENT) weeklyMap[week].present++;
        else if (rec.status === AttendanceStatus.LATE) weeklyMap[week].late++;
        else if (rec.status === AttendanceStatus.UNEXCUSED_ABSENCE) weeklyMap[week].absent++;
        else if (rec.status === AttendanceStatus.EXCUSED_ABSENCE) weeklyMap[week].excused++;
      }
    }

    const weeks = Object.keys(weeklyMap)
      .map(Number)
      .sort((a, b) => a - b);

    return weeks.map((week) => {
      const data = weeklyMap[week];
      const attendanceRate = data.total > 0 ? Number((((data.present + data.late) / data.total) * 100).toFixed(1)) : 100;
      const absentRate = data.total > 0 ? Number(((data.absent / data.total) * 100).toFixed(1)) : 0;
      const lateRate = data.total > 0 ? Number(((data.late / data.total) * 100).toFixed(1)) : 0;

      return {
        week: `Tuần ${week}`,
        weekNumber: week,
        attendanceRate,
        absentRate,
        lateRate,
        totalRecords: data.total,
      };
    });
  }

  // 5. Phân tích theo Ca học & Ngày trong tuần (Time Slot Impact)
  async getTimeSlotAnalysis() {
    const classSections = await prisma.classSection.findMany({
      include: {
        sessions: {
          where: { status: 'COMPLETED' },
          include: { records: true },
        },
      },
    });

    // Nhóm theo ngày trong tuần: Thứ 2 đến Thứ 7
    const dayMap: Record<number, { total: number; absent: number; late: number }> = {
      2: { total: 0, absent: 0, late: 0 },
      3: { total: 0, absent: 0, late: 0 },
      4: { total: 0, absent: 0, late: 0 },
      5: { total: 0, absent: 0, late: 0 },
      6: { total: 0, absent: 0, late: 0 },
      7: { total: 0, absent: 0, late: 0 },
    };

    // Nhóm theo ca học: Ca sáng (Tiết 1-3), Ca trưa (Tiết 4-6), Ca chiều (Tiết 7-9)
    const slotMap: Record<string, { total: number; absent: number; late: number }> = {
      'Sáng sớm (Tiết 1-3)': { total: 0, absent: 0, late: 0 },
      'Giữa trưa (Tiết 4-6)': { total: 0, absent: 0, late: 0 },
      'Chiều muộn (Tiết 7-9)': { total: 0, absent: 0, late: 0 },
    };

    for (const cs of classSections) {
      let slotKey = 'Sáng sớm (Tiết 1-3)';
      if (cs.startPeriod >= 4 && cs.startPeriod <= 6) slotKey = 'Giữa trưa (Tiết 4-6)';
      else if (cs.startPeriod >= 7) slotKey = 'Chiều muộn (Tiết 7-9)';

      for (const s of cs.sessions) {
        for (const r of s.records) {
          if (dayMap[cs.dayOfWeek]) {
            dayMap[cs.dayOfWeek].total++;
            if (r.status === AttendanceStatus.UNEXCUSED_ABSENCE) dayMap[cs.dayOfWeek].absent++;
            if (r.status === AttendanceStatus.LATE) dayMap[cs.dayOfWeek].late++;
          }

          slotMap[slotKey].total++;
          if (r.status === AttendanceStatus.UNEXCUSED_ABSENCE) slotMap[slotKey].absent++;
          if (r.status === AttendanceStatus.LATE) slotMap[slotKey].late++;
        }
      }
    }

    const dayLabels: Record<number, string> = {
      2: 'Thứ Hai',
      3: 'Thứ Ba',
      4: 'Thứ Tư',
      5: 'Thứ Năm',
      6: 'Thứ Sáu',
      7: 'Thứ Bảy',
    };

    const days = Object.keys(dayMap).map((d) => {
      const dayNum = Number(d);
      const data = dayMap[dayNum];
      const absentRate = data.total > 0 ? Number(((data.absent / data.total) * 100).toFixed(1)) : 0;
      return {
        day: dayLabels[dayNum] || `Thứ ${dayNum}`,
        absentRate,
        total: data.total,
      };
    });

    const slots = Object.keys(slotMap).map((slotName) => {
      const data = slotMap[slotName];
      const absentRate = data.total > 0 ? Number(((data.absent / data.total) * 100).toFixed(1)) : 0;
      const lateRate = data.total > 0 ? Number(((data.late / data.total) * 100).toFixed(1)) : 0;
      return {
        slot: slotName,
        absentRate,
        lateRate,
        total: data.total,
      };
    });

    return {
      days,
      slots,
    };
  }
}
