import { PrismaClient, UserRole, AttendanceStatus, SessionStatus, EnrollmentStatus, WarningLevel } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Bắt đầu nạp dữ liệu mẫu Hệ Thống Điểm Danh Sinh Viên & Phân Tích Cảnh Báo Học Vụ...');

  // 1. Dọn dẹp dữ liệu cũ theo thứ tự ràng buộc
  await prisma.auditLog.deleteMany();
  await prisma.earlyWarning.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.attendanceSession.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.classSection.deleteMany();
  await prisma.semester.deleteMany();
  await prisma.course.deleteMany();
  await prisma.student.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.faculty.deleteMany();
  await prisma.warningRuleConfig.deleteMany();
  await prisma.user.deleteMany();

  console.log('🧹 Đã dọn dẹp sạch sẽ dữ liệu cũ.');

  const passwordHash = await bcrypt.hash('Admin@123', 10);
  const teacherHash = await bcrypt.hash('Teacher@123', 10);
  const studentHash = await bcrypt.hash('Student@123', 10);

  // 2. Tạo Quy tắc cảnh báo sớm (WarningRuleConfig)
  await prisma.warningRuleConfig.create({
    data: {
      name: 'Quy chế đào tạo học chế tín chỉ chuẩn',
      maxAbsentPercent: 20.0,      // Vắng >= 20% (từ 3 buổi/15 buổi) -> Cấm thi
      consecutiveAbsentMax: 3,     // Vắng 3 tuần liên tiếp -> Nguy cơ bỏ học
      midtermCheckpointWeek: 7,    // Mốc kiểm tra tuần thứ 7 giữa kỳ
      midtermMaxAbsent: 2,         // Tại tuần 7 vắng >= 2 buổi -> Cảnh báo nguy cơ cao
    },
  });

  // 3. Tạo Khoa / Viện
  const fitFaculty = await prisma.faculty.create({
    data: {
      code: 'CNTT',
      name: 'Khoa Công nghệ Thông tin',
      description: 'Đào tạo kỹ sư phần mềm, mạng máy tính và hệ thống thông tin',
    },
  });

  const isFaculty = await prisma.faculty.create({
    data: {
      code: 'HTTT',
      name: 'Khoa Hệ thống Thông tin & Khoa học Dữ liệu',
      description: 'Đào tạo phân tích dữ liệu và hệ thống thông tin quản lý',
    },
  });

  // 4. Tạo Tài khoản Quản trị viên (Phòng Đào tạo)
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@school.edu.vn',
      passwordHash,
      fullName: 'Phòng Đào Tạo & Khảo Thí',
      role: UserRole.ADMIN,
    },
  });

  // 5. Tạo Giảng viên (Teachers)
  const teachersData = [
    {
      email: 'gv.hung@school.edu.vn',
      fullName: 'TS. Nguyễn Văn Hùng',
      teacherCode: 'GV001',
      phone: '0903111222',
      title: 'Tiến sĩ - Trưởng bộ môn KTPM',
      facultyId: fitFaculty.id,
    },
    {
      email: 'gv.mai@school.edu.vn',
      fullName: 'ThS. Trần Thị Mai',
      teacherCode: 'GV002',
      phone: '0903333444',
      title: 'Thạc sĩ - Giảng viên chính',
      facultyId: fitFaculty.id,
    },
    {
      email: 'gv.nam@school.edu.vn',
      fullName: 'TS. Lê Hoàng Nam',
      teacherCode: 'GV003',
      phone: '0903555666',
      title: 'Tiến sĩ - Bộ môn Khoa học máy tính',
      facultyId: fitFaculty.id,
    },
    {
      email: 'gv.bao@school.edu.vn',
      fullName: 'ThS. Phạm Quốc Bảo',
      teacherCode: 'GV004',
      phone: '0903777888',
      title: 'Thạc sĩ - Bộ môn Mạng máy tính',
      facultyId: fitFaculty.id,
    },
  ];

  const createdTeachers: any[] = [];
  for (const t of teachersData) {
    const user = await prisma.user.create({
      data: {
        email: t.email,
        passwordHash: teacherHash,
        fullName: t.fullName,
        role: UserRole.TEACHER,
      },
    });

    const teacher = await prisma.teacher.create({
      data: {
        teacherCode: t.teacherCode,
        fullName: t.fullName,
        email: t.email,
        phone: t.phone,
        title: t.title,
        facultyId: t.facultyId,
        userId: user.id,
      },
    });
    createdTeachers.push(teacher);
  }

  // 6. Tạo Sinh viên (Students) - 25 sinh viên
  const studentNames = [
    { name: 'Nguyễn Văn An', code: 'SV210001', email: 'sv.an@school.edu.vn', phone: '0912000001', note: 'Chăm chỉ, đi học đầy đủ 100%' },
    { name: 'Trần Thị Bình', code: 'SV210002', email: 'sv.binh@school.edu.vn', phone: '0912000002', note: 'Chuyên cần tốt, vắng 1 buổi có phép' },
    { name: 'Lê Văn Cường', code: 'SV210003', email: 'sv.cuong@school.edu.vn', phone: '0912000003', note: 'Cảnh báo nguy cơ cao: vắng 2 buổi tại tuần 5' },
    { name: 'Phạm Quốc Dũng', code: 'SV210004', email: 'sv.dung@school.edu.vn', phone: '0912000004', note: 'Bị cấm thi: vắng 4 buổi (vượt 20%)' },
    { name: 'Hoàng Thị Em', code: 'SV210005', email: 'sv.em@school.edu.vn', phone: '0912000005', note: 'Nguy cơ bỏ học: vắng 3 tuần liên tiếp 6,7,8' },
    { name: 'Vũ Minh Đức', code: 'SV210006', email: 'sv.duc@school.edu.vn', phone: '0912000006', note: 'Bình thường' },
    { name: 'Đặng Ngọc Giang', code: 'SV210007', email: 'sv.giang@school.edu.vn', phone: '0912000007', note: 'Bình thường' },
    { name: 'Bùi Thanh Hải', code: 'SV210008', email: 'sv.hai@school.edu.vn', phone: '0912000008', note: 'Bình thường' },
    { name: 'Đỗ Quang Huy', code: 'SV210009', email: 'sv.huy@school.edu.vn', phone: '0912000009', note: 'Cảnh báo nhẹ' },
    { name: 'Hồ Mỹ Khanh', code: 'SV210010', email: 'sv.khanh@school.edu.vn', phone: '0912000010', note: 'Bình thường' },
    { name: 'Dương Tấn Lộc', code: 'SV210011', email: 'sv.loc@school.edu.vn', phone: '0912000011', note: 'Bình thường' },
    { name: 'Ngô Trọng Nghĩa', code: 'SV210012', email: 'sv.nghia@school.edu.vn', phone: '0912000012', note: 'Bình thường' },
    { name: 'Phan Thảo Oanh', code: 'SV210013', email: 'sv.oanh@school.edu.vn', phone: '0912000013', note: 'Bình thường' },
    { name: 'Trịnh Hoài Phong', code: 'SV210014', email: 'sv.phong@school.edu.vn', phone: '0912000014', note: 'Vắng 2 buổi' },
    { name: 'Võ Minh Quân', code: 'SV210015', email: 'sv.quan@school.edu.vn', phone: '0912000015', note: 'Bình thường' },
    { name: 'Mai Như Quỳnh', code: 'SV210016', email: 'sv.quynh@school.edu.vn', phone: '0912000016', note: 'Bình thường' },
    { name: 'Lý Quốc Sơn', code: 'SV210017', email: 'sv.son@school.edu.vn', phone: '0912000017', note: 'Bình thường' },
    { name: 'Tạ Minh Tâm', code: 'SV210018', email: 'sv.tam@school.edu.vn', phone: '0912000018', note: 'Bình thường' },
    { name: 'Lương Ánh Tuyết', code: 'SV210019', email: 'sv.tuyet@school.edu.vn', phone: '0912000019', note: 'Bình thường' },
    { name: 'Cao Quốc Uy', code: 'SV210020', email: 'sv.uy@school.edu.vn', phone: '0912000020', note: 'Bình thường' },
  ];

  const createdStudents: any[] = [];
  for (const s of studentNames) {
    const user = await prisma.user.create({
      data: {
        email: s.email,
        passwordHash: studentHash,
        fullName: s.name,
        role: UserRole.STUDENT,
      },
    });

    const student = await prisma.student.create({
      data: {
        studentCode: s.code,
        fullName: s.name,
        email: s.email,
        phone: s.phone,
        className: '21DTH01',
        major: 'Kỹ thuật phần mềm',
        academicYear: '2021 - 2025',
        userId: user.id,
      },
    });
    createdStudents.push(student);
  }

  // 7. Tạo Học kỳ (Semester)
  const semester = await prisma.semester.create({
    data: {
      code: '2024_1',
      name: 'Học kỳ 1 (Năm học 2024 - 2025)',
      academicYear: '2024 - 2025',
      startDate: new Date('2024-09-02'),
      endDate: new Date('2024-12-25'),
      isCurrent: true,
    },
  });

  // 8. Tạo Danh sách Môn học (Courses)
  const courseWeb = await prisma.course.create({
    data: {
      code: 'IT001',
      name: 'Lập trình Web nâng cao (React & Node.js)',
      credits: 3,
      totalSessions: 15,
      maxAbsentAllowed: 3,
      facultyId: fitFaculty.id,
      description: 'Xây dựng ứng dụng web hiện đại full-stack',
    },
  });

  const courseDB = await prisma.course.create({
    data: {
      code: 'IT002',
      name: 'Cơ sở dữ liệu nâng cao & Tối ưu hóa',
      credits: 3,
      totalSessions: 15,
      maxAbsentAllowed: 3,
      facultyId: fitFaculty.id,
      description: 'Thiết kế chỉ mục, phân vùng và tối ưu hóa truy vấn SQL',
    },
  });

  const courseDSA = await prisma.course.create({
    data: {
      code: 'IT003',
      name: 'Cấu trúc dữ liệu & Giải thuật ứng dụng',
      credits: 4,
      totalSessions: 15,
      maxAbsentAllowed: 3,
      facultyId: fitFaculty.id,
      description: 'Giải thuật đồ thị, quy hoạch động và cấu trúc nâng cao',
    },
  });

  const courseNet = await prisma.course.create({
    data: {
      code: 'IT004',
      name: 'Mạng máy tính & An toàn thông tin',
      credits: 3,
      totalSessions: 15,
      maxAbsentAllowed: 3,
      facultyId: fitFaculty.id,
      description: 'Môn học ca sáng sớm thứ 7 (môn có tỷ lệ sinh viên vắng cao bất thường)',
    },
  });

  // 9. Tạo Lớp học phần (ClassSections)
  const classWeb = await prisma.classSection.create({
    data: {
      sectionCode: 'IT001.N11',
      courseId: courseWeb.id,
      semesterId: semester.id,
      teacherId: createdTeachers[0].id, // TS. Nguyễn Văn Hùng
      room: 'B1.02',
      dayOfWeek: 2, // Thứ 2
      startPeriod: 1,
      endPeriod: 3,
      maxStudents: 50,
    },
  });

  const classDB = await prisma.classSection.create({
    data: {
      sectionCode: 'IT002.N12',
      courseId: courseDB.id,
      semesterId: semester.id,
      teacherId: createdTeachers[1].id, // ThS. Trần Thị Mai
      room: 'A2.301',
      dayOfWeek: 3, // Thứ 3
      startPeriod: 4,
      endPeriod: 6,
      maxStudents: 50,
    },
  });

  const classDSA = await prisma.classSection.create({
    data: {
      sectionCode: 'IT003.N13',
      courseId: courseDSA.id,
      semesterId: semester.id,
      teacherId: createdTeachers[2].id, // TS. Lê Hoàng Nam
      room: 'C3.102',
      dayOfWeek: 4, // Thứ 4
      startPeriod: 7,
      endPeriod: 9,
      maxStudents: 50,
    },
  });

  const classNet = await prisma.classSection.create({
    data: {
      sectionCode: 'IT004.N14',
      courseId: courseNet.id,
      semesterId: semester.id,
      teacherId: createdTeachers[3].id, // ThS. Phạm Quốc Bảo
      room: 'D1.405',
      dayOfWeek: 7, // Thứ 7 (Ca sáng sớm -> nhiều SV nghỉ)
      startPeriod: 1,
      endPeriod: 3,
      maxStudents: 50,
    },
  });

  const classSections = [classWeb, classDB, classDSA, classNet];

  // 10. Đăng ký sinh viên vào các lớp (Enrollment)
  console.log('📝 Đang ghi danh sinh viên vào các lớp học phần...');
  const enrollmentData: any[] = [];
  for (const cs of classSections) {
    for (const st of createdStudents) {
      enrollmentData.push({
        classSectionId: cs.id,
        studentId: st.id,
        status: EnrollmentStatus.STUDYING,
      });
    }
  }
  await prisma.enrollment.createMany({ data: enrollmentData });

  // 11. Tạo 15 Buổi học / Tuần học cho mỗi lớp
  console.log('📅 Đang khởi tạo 15 tuần học và dữ liệu điểm danh thực tế...');
  const startDate = new Date('2024-09-02');
  const allAttendanceRecords: any[] = [];

  for (const cs of classSections) {
    for (let week = 1; week <= 15; week++) {
      const sessionDate = new Date(startDate);
      sessionDate.setDate(startDate.getDate() + (week - 1) * 7 + (cs.dayOfWeek - 2));

      const isCompleted = week <= 10;
      const session = await prisma.attendanceSession.create({
        data: {
          classSectionId: cs.id,
          sessionNumber: week,
          sessionDate,
          topic: `Tuần ${week}: Nội dung chuyên đề bài giảng số ${week}`,
          status: isCompleted ? SessionStatus.COMPLETED : SessionStatus.SCHEDULED,
        },
      });

      // Điểm danh cho tuần 1 đến 10
      if (isCompleted) {
        for (let i = 0; i < createdStudents.length; i++) {
          const st = createdStudents[i];
          let status: AttendanceStatus = AttendanceStatus.PRESENT;
          let note: string | null = null;

          // Cố ý thiết lập các kịch bản cụ thể cho sinh viên để phục vụ thuật toán cảnh báo & phân tích
          if (cs.sectionCode === 'IT001.N11') {
            // Lớp Lập trình Web
            if (st.studentCode === 'SV210001') {
              // SV 1: Đi học đầy đủ 100%
              status = AttendanceStatus.PRESENT;
            } else if (st.studentCode === 'SV210002') {
              // SV 2: Vắng 1 buổi tuần 3 có phép
              if (week === 3) {
                status = AttendanceStatus.EXCUSED_ABSENCE;
                note = 'Xin phép về quê có giấy gia đình';
              }
            } else if (st.studentCode === 'SV210003') {
              // SV 3: Vắng 2 buổi (tuần 2, tuần 5) -> CẢNH BÁO NGUY CƠ CAO TẠI TUẦN 5
              if (week === 2 || week === 5) {
                status = AttendanceStatus.UNEXCUSED_ABSENCE;
                note = 'Vắng không phép';
              }
            } else if (st.studentCode === 'SV210004') {
              // SV 4: Vắng 4 buổi (tuần 2, 4, 7, 9) -> BỊ CẤM THI
              if ([2, 4, 7, 9].includes(week)) {
                status = AttendanceStatus.UNEXCUSED_ABSENCE;
                note = 'Vắng không có lý do';
              }
            } else if (st.studentCode === 'SV210005') {
              // SV 5: Vắng 3 tuần liên tiếp 6, 7, 8 -> NGUY CƠ BỎ HỌC
              if ([6, 7, 8].includes(week)) {
                status = AttendanceStatus.UNEXCUSED_ABSENCE;
                note = 'Nghỉ liên tiếp không liên lạc được';
              }
            } else {
              // Các sinh viên khác: thỉnh thoảng trễ hoặc vắng 1 buổi ngẫu nhiên
              if ((i + week) % 13 === 0) {
                status = AttendanceStatus.LATE;
                note = 'Vào lớp trễ 15 phút';
              } else if ((i + week) % 19 === 0) {
                status = AttendanceStatus.UNEXCUSED_ABSENCE;
              }
            }
          } else if (cs.sectionCode === 'IT004.N14') {
            // Lớp Mạng máy tính (Thứ 7 sáng sớm): Tỷ lệ vắng cao bất thường (Môn học có vấn đề)
            if (st.studentCode === 'SV210004' || st.studentCode === 'SV210005') {
              if (week % 2 === 0) status = AttendanceStatus.UNEXCUSED_ABSENCE;
            } else if ((i + week) % 3 === 0) {
              status = AttendanceStatus.UNEXCUSED_ABSENCE;
              note = 'Ngủ quên ca sáng';
            } else if ((i + week) % 5 === 0) {
              status = AttendanceStatus.LATE;
              note = 'Kẹt xe ca sáng';
            }
          } else {
            // Các lớp khác: phân phối thông thường
            if (st.studentCode === 'SV210004' && [3, 6, 8].includes(week)) {
              status = AttendanceStatus.UNEXCUSED_ABSENCE;
            } else if ((i * 3 + week) % 17 === 0) {
              status = AttendanceStatus.UNEXCUSED_ABSENCE;
            }
          }

          allAttendanceRecords.push({
            sessionId: session.id,
            studentId: st.id,
            status,
            note,
          });
        }
      }
    }
  }

  console.log(`⚡ Đang lưu đồng loạt ${allAttendanceRecords.length} bản ghi điểm danh...`);
  await prisma.attendanceRecord.createMany({ data: allAttendanceRecords });

  // 12. Tạo Bảng Cảnh báo sớm (Early Warnings) thực tế theo dữ liệu đã điểm danh
  console.log('🚨 Đang kích hoạt các bản ghi Cảnh báo học vụ sớm (n lần tại tuần k)...');

  // Cảnh báo 1: SV210003 - Lê Văn Cường vắng 2 buổi tại tuần k=5 (Nguy cơ cấm thi)
  const sv3 = createdStudents.find((s) => s.studentCode === 'SV210003');
  await prisma.earlyWarning.create({
    data: {
      studentId: sv3.id,
      classSectionId: classWeb.id,
      weekNumber: 5,
      absentCount: 2,
      totalSessions: 15,
      warningLevel: WarningLevel.ORANGE,
      reason: 'Sinh viên đã vắng 2/15 buổi tại mốc Tuần 5. Nguy cơ chạm ngưỡng cấm thi (ngưỡng tối đa: 3 buổi).',
      isResolved: false,
    },
  });

  // Cảnh báo 2: SV210004 - Phạm Quốc Dũng vắng 4 buổi tại tuần k=9 (ĐÃ BỊ CẤM THI)
  const sv4 = createdStudents.find((s) => s.studentCode === 'SV210004');
  await prisma.earlyWarning.create({
    data: {
      studentId: sv4.id,
      classSectionId: classWeb.id,
      weekNumber: 9,
      absentCount: 4,
      totalSessions: 15,
      warningLevel: WarningLevel.RED,
      reason: 'Sinh viên đã vắng 4 buổi (vượt quá 20% tổng số buổi quy định). ĐÃ BỊ CẤM THI HỌC PHẦN.',
      isResolved: false,
    },
  });

  // Cập nhật trạng thái enrollment của SV210004 thành PROHIBITED_EXAM
  await prisma.enrollment.updateMany({
    where: { studentId: sv4.id, classSectionId: classWeb.id },
    data: { status: EnrollmentStatus.PROHIBITED_EXAM },
  });

  // Cảnh báo 3: SV210005 - Hoàng Thị Em vắng 3 tuần liên tiếp 6,7,8 tại tuần k=8 (NGUY CƠ BỎ HỌC)
  const sv5 = createdStudents.find((s) => s.studentCode === 'SV210005');
  await prisma.earlyWarning.create({
    data: {
      studentId: sv5.id,
      classSectionId: classWeb.id,
      weekNumber: 8,
      absentCount: 3,
      totalSessions: 15,
      warningLevel: WarningLevel.DROP_RISK,
      reason: 'Sinh viên vắng 3 tuần liên tiếp (Tuần 6, Tuần 7, Tuần 8). Cảnh báo nguy cơ thôi học / bỏ học.',
      isResolved: false,
    },
  });

  console.log('✅ Khởi tạo dữ liệu mẫu hoàn tất thành công!');
  console.log('====================================================');
  console.log('TÀI KHOẢN ĐĂNG NHẬP KIỂM THỬ:');
  console.log('1. Quản trị viên (Đào tạo): admin@school.edu.vn | Admin@123');
  console.log('2. Giảng viên 1 (Lập trình Web): gv.hung@school.edu.vn | Teacher@123');
  console.log('3. Giảng viên 2 (Cơ sở dữ liệu): gv.mai@school.edu.vn | Teacher@123');
  console.log('4. Giảng viên 4 (Mạng máy tính): gv.bao@school.edu.vn | Teacher@123');
  console.log('5. Sinh viên (100% chuyên cần): sv.an@school.edu.vn | Student@123');
  console.log('6. Sinh viên (Cảnh báo vắng): sv.cuong@school.edu.vn | Student@123');
  console.log('7. Sinh viên (Bị cấm thi): sv.dung@school.edu.vn | Student@123');
  console.log('====================================================');
}

main()
  .catch((e) => {
    console.error('❌ Lỗi khi khởi tạo seed data:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
