import { describe, it, expect } from 'vitest';
import {
  calculateDistanceMeters,
  generateRotatingOtp,
  verifyRotatingOtp,
} from '../src/services/checkin.service';
import { ImportService } from '../src/services/import.service';

describe('Smart Check-in (GPS Haversine & Rotating OTP) Tests', () => {
  it('Tính khoảng cách GPS chính xác (0m khi cùng tọa độ)', () => {
    const d = calculateDistanceMeters(10.87, 106.803, 10.87, 106.803);
    expect(d).toBe(0);
  });

  it('Phát hiện tọa độ ngoài bán kính 300m (~1.1km lệch 0.01 độ vĩ độ)', () => {
    const d = calculateDistanceMeters(10.87, 106.803, 10.88, 106.803);
    expect(d).toBeGreaterThan(1000);
    expect(d).toBeLessThan(1200);
  });

  it('Sinh và xác thực OTP 6 chữ số động (hỗ trợ cả chu kỳ trước đó)', () => {
    const seed = 'test-secret-seed-123456';
    const now = 1_700_000_000_000;
    const { otp } = generateRotatingOtp(seed, 45, now);

    expect(otp).toMatch(/^\d{6}$/);
    expect(verifyRotatingOtp(seed, 45, otp, now)).toBe(true);
    // Chu kỳ kế tiếp (+45s) vẫn hợp lệ trong grace window 1 chu kỳ
    expect(verifyRotatingOtp(seed, 45, otp, now + 45_000)).toBe(true);
    // Sau 2 chu kỳ (+95s) phải hết hạn
    expect(verifyRotatingOtp(seed, 45, otp, now + 95_000)).toBe(false);
    // Sai mã
    expect(verifyRotatingOtp(seed, 45, '999999', now)).toBe(false);
  });
});

describe('Excel 2-Sheet Import Template & Parser Tests', () => {
  it('Sinh file Excel mẫu 2 Sheet và parse hợp lệ không có lỗi', () => {
    const importService = new ImportService();
    const buffer = importService.generateTemplateWorkbook();
    const parsed = importService.parseAndValidateWorkbook(buffer);

    expect(parsed.summary.validClasses).toBe(2);
    expect(parsed.summary.validStudents).toBe(2);
    expect(parsed.summary.errorCount).toBe(0);
    expect(parsed.classes[0].sectionCode).toBe('IT005.N11');
    expect(parsed.students[0].courseCodes).toEqual(['IT005', 'IT006']);
  });
});
