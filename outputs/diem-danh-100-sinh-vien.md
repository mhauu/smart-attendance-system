# Thử tải điểm danh QR/OTP sau tối ưu

**Ngày 17/12/2026 · Nhánh hhau · Backend cục bộ và Supabase test**

## Kết quả chính

Cả ba đợt gửi 100 yêu cầu đồng thời với IP riêng đều lưu đủ 100 bản ghi, không có cờ vi phạm, mỗi đợt hoàn thành trong khoảng 2,87 giây. Khi dùng chung IP, 100 lượt được lưu trong 3,93 giây, 99 lượt có cờ cảnh báo. Mỗi đợt dùng một phiên mới trong cùng lớp 200 sinh viên.

| Đợt | IP | Gửi | API ghi nhận | Bản ghi DB | Nhật ký khôi phục | Gắn cờ | P50 (ms) | P95 (ms) | Cả đợt (ms) |
|---:|:---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Riêng | 1 | 1 | 1 | 1 | 0 | 2832 | 2832 | 2832 |
| 2 | Riêng | 4 | 4 | 4 | 4 | 0 | 2737 | 2738 | 2738 |
| 3 | Riêng | 5 | 5 | 5 | 5 | 0 | 2737 | 2738 | 2738 |
| 4 | Riêng | 10 | 10 | 10 | 10 | 0 | 2790 | 2791 | 2791 |
| 5 | Riêng | 30 | 30 | 30 | 30 | 0 | 2809 | 2811 | 2812 |
| 6 | Riêng | 50 | 50 | 50 | 50 | 0 | 2799 | 2804 | 2804 |
| 7 | Riêng | 100 | 100 | 100 | 100 | 0 | 2869 | 2876 | 2877 |
| 8 | Riêng | 100 | 100 | 100 | 100 | 0 | 2856 | 2864 | 2864 |
| 9 | Riêng | 100 | 100 | 100 | 100 | 0 | 2864 | 2872 | 2872 |
| 10 | Chung | 100 | 100 | 100 | 100 | 99 | 3917 | 3927 | 3927 |

P50 và P95 đo từ thời điểm bắt đầu phát đồng loạt đến khi nhận đủ phản hồi của 50% và 95% yêu cầu. Bộ đếm API bao gồm cả lượt ghi nhận tạm kèm cờ. Bộ đếm DB lấy từ bảng điểm danh và số mục trong nhật ký riêng của phiên sau khi tất cả phản hồi đã về.

## So với lần đo trước

- Trước tối ưu, ba lần gửi 5 lượt đều chỉ ghi nhận 4/5, mỗi lần mất 7,71–8,38 giây. Lần đo cuối ở 5 lượt đạt 5/5 trong 2,738 giây.
- Sau khi ghi theo lô nhưng trước khi sửa hạn mức, cả ba đợt 100 IP riêng đều thành công. Đợt chung IP chỉ đạt 91/100 vì IP đó đã gửi 9 yêu cầu trong hạn mức 100 yêu cầu trên 15 phút. Chín lượt bị từ chối vì giới hạn tần suất. Kết quả trung gian được giữ trong tệp JSON.
- Bản cuối áp dụng hạn mức theo tài khoản có JWT sinh viên hợp lệ trên hai API tra cứu phiên và nộp điểm danh. Kiểm tra trùng IP vẫn hoạt động riêng. Khi cả lớp dùng chung mạng và tính năng này bật, giảng viên sẽ thấy nhiều cảnh báo. Trùng IP tự nó chưa đủ để kết luận gian lận.

## Cách đo

- Một tiến trình Node.js, Express, Prisma, PgBouncer với nhóm 13 kết nối như lần trước. Backend trên máy phát triển, Supabase test ở Tokyo. Cấu hình hạn mức được giữ nguyên. Dữ liệu tổng hợp tạo trực tiếp trong schema tạm có 40.000 sinh viên, 200.000 lượt ghi danh, 1.000 lớp và 15.000 buổi ban đầu. Các câu SQL của bản biên dịch thử nghiệm được chỉ rõ tên schema tạm để cô lập dữ liệu.
- Gửi HTTP qua localhost vào `POST /api/checkin/student/submit`. Mỗi yêu cầu có JWT sinh viên, OTP và mã phiên hợp lệ, thiết bị riêng, GPS trong bán kính. Địa chỉ IP được mô phỏng qua header trong môi trường kiểm thử. Không gửi lại yêu cầu lỗi. Không tính thời gian đăng nhập, xin quyền GPS, quét camera hay mạng giữa điện thoại và máy chủ.
- Giữ khóa theo phiên và ghi theo lô tối đa 200 lượt. Lỗi nghiệp vụ được trả riêng. Lỗi ghi làm hoàn tác cả giao dịch. Không tăng số kết nối hoặc thay đổi vùng triển khai.
- Kiểm tra bổ sung trên DB test đã đạt với lượt trùng, OTP sai, trùng IP và thiết bị, GPS ngoài phạm vi, phục hồi ghi chú và trạng thái nghỉ có phép sau khi hủy, từ chối sau khi đóng. Đã xác nhận cả hai schema thử nghiệm được xóa.

## Phạm vi kết luận

Đạt mục tiêu 100 sinh viên gửi cùng thời điểm vào một phiên trong các đợt đã đo. Chưa xác định mức tối đa, tải liên tục trong giờ cao điểm hay khả năng phục vụ nhiều lớp đồng thời. Các lần chạy tiếp theo có thể khác theo độ trễ kết nối, tài nguyên DB và vị trí backend.
