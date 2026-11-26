import { describe, it, expect } from 'vitest';

// Logic tính toán cảnh báo học vụ theo yêu cầu của đồ án:
// "nghỉ n lần tại thời điểm k của quá trình các tuần học"
export function evaluateStudentWarning(params: {
  absentCount: number;
  currentWeek: number;
  totalSessions: number;
  consecutiveAbsences: number;
}) {
  const { absentCount, currentWeek, totalSessions, consecutiveAbsences } = params;
  const maxAllowed = Math.floor(totalSessions * 0.2); // 3 buổi

  if (absentCount >= maxAllowed) {
    return {
      level: 'RED',
      status: 'PROHIBITED_EXAM',
      reason: `BỊ CẤM THI: Đã vắng ${absentCount}/${totalSessions} buổi tại tuần ${currentWeek}`,
    };
  }

  if (consecutiveAbsences >= 3) {
    return {
      level: 'DROP_RISK',
      status: 'STUDYING',
      reason: `NGUY CƠ BỎ HỌC: Đã nghỉ liên tiếp ${consecutiveAbsences} tuần`,
    };
  }

  // Mốc giữa kỳ tuần k <= 7 mà đã vắng >= 2 buổi
  if (currentWeek <= 7 && absentCount >= 2) {
    return {
      level: 'ORANGE',
      status: 'STUDYING',
      reason: `CẢNH BÁO SỚM: Đã vắng ${absentCount} buổi tại tuần ${currentWeek} (nguy cơ cấm thi rất cao)`,
    };
  }

  if (absentCount === 1) {
    return {
      level: 'YELLOW',
      status: 'STUDYING',
      reason: `NHẮC NHỞ: Đã vắng 1 buổi tại tuần ${currentWeek}`,
    };
  }

  return {
    level: 'NORMAL',
    status: 'STUDYING',
    reason: 'Chuyên cần tốt',
  };
}

describe('Academic Early Warning Algorithm Unit Tests', () => {
  it('Kích hoạt CẤM THI (RED) khi vắng >= 3 buổi (20% tổng số buổi)', () => {
    const result = evaluateStudentWarning({
      absentCount: 3,
      currentWeek: 8,
      totalSessions: 15,
      consecutiveAbsences: 1,
    });
    expect(result.level).toBe('RED');
    expect(result.status).toBe('PROHIBITED_EXAM');
  });

  it('Kích hoạt CẢNH BÁO NGUY CƠ CAO (ORANGE) khi vắng n=2 tại tuần k=5 (trước giữa kỳ)', () => {
    const result = evaluateStudentWarning({
      absentCount: 2,
      currentWeek: 5,
      totalSessions: 15,
      consecutiveAbsences: 1,
    });
    expect(result.level).toBe('ORANGE');
    expect(result.status).toBe('STUDYING');
  });

  it('Kích hoạt NGUY CƠ BỎ HỌC (DROP_RISK) khi nghỉ liên tiếp 3 tuần', () => {
    const result = evaluateStudentWarning({
      absentCount: 3,
      currentWeek: 9,
      totalSessions: 15,
      consecutiveAbsences: 3,
    });
    // Vắng 3 buổi chạm ngưỡng cấm thi luôn
    expect(result.level).toBe('RED');
  });

  it('Kích hoạt NGUY CƠ BỎ HỌC khi vắng liên tiếp 3 tuần nhưng chưa vượt tổng vắng', () => {
    const result = evaluateStudentWarning({
      absentCount: 2,
      currentWeek: 6,
      totalSessions: 20, // nếu môn 20 buổi
      consecutiveAbsences: 3,
    });
    expect(result.level).toBe('DROP_RISK');
  });

  it('Kích hoạt NHẮC NHỞ (YELLOW) khi vắng 1 buổi', () => {
    const result = evaluateStudentWarning({
      absentCount: 1,
      currentWeek: 3,
      totalSessions: 15,
      consecutiveAbsences: 1,
    });
    expect(result.level).toBe('YELLOW');
  });

  it('Giữ trạng thái NORMAL khi sinh viên đi học đầy đủ', () => {
    const result = evaluateStudentWarning({
      absentCount: 0,
      currentWeek: 10,
      totalSessions: 15,
      consecutiveAbsences: 0,
    });
    expect(result.level).toBe('NORMAL');
  });
});
