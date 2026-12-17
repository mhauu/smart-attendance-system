# Báo cáo thử tải hệ thống điểm danh

**17/12/2026 · Nhánh hhau · Backend cục bộ kết nối Supabase test tại Tokyo**

## Kết quả chính

| Bài thử | Kết quả | Thời gian cả đợt |
|---|---|---:|
| Đăng nhập, 1.000 sinh viên có IP riêng | 130/1.000 thành công (13,0%) | 16,911 giây |
| Đăng nhập, 1.000 sinh viên chung IP | 10/1.000 thành công, 990 yêu cầu bị giới hạn | 2,130 giây |
| Nhập Excel | 40.000 hồ sơ và 200.000 lượt ghi danh, không bỏ qua dòng nào | 6 phút 31,911 giây |
| Điểm danh QR/OTP sau tối ưu | Ba đợt 100/100 với IP riêng | 2,864–2,877 giây |

**Chưa đáp ứng được 1.000 lượt đăng nhập đồng thời.** Ở bài thử IP riêng, 870 truy vấn tài khoản hết thời gian chờ lấy kết nối Prisma (P2024). Khi dùng chung IP, hạn mức đăng nhập là 10 yêu cầu mỗi phút. Hai tình huống cần cách xử lý khác nhau.

## 1. Đăng nhập

### Kết quả qua API

| Gửi | IP | Đỉnh đang xử lý | HTTP 200 | HTTP 500 | HTTP 429 | Nhật ký LOGIN | Thành công trong 5 giây | Tổng (giây) |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | Riêng | 1 | 1 | 0 | 0 | 1 | 1 | 1,796 |
| 10 | Riêng | 10 | 10 | 0 | 0 | 10 | 10 | 3,077 |
| 50 | Riêng | 50 | 50 | 0 | 0 | 50 | 11 | 6,614 |
| 100 | Riêng | 100 | 100 | 0 | 0 | 100 | 0 | 12,691 |
| 1.000 | Riêng | 1.000 | 130 | 870 | 0 | 130 | 0 | 16,911 |
| 1.000 | Chung | 11 | 10 | 0 | 990 | 10 | 10 | 2,130 |

Mỗi yêu cầu dùng một tài khoản sinh viên giả có thông tin đăng nhập hợp lệ. Thành công được tính khi API trả HTTP 200, đúng tài khoản và xác minh được cả hai JWT. Nhật ký LOGIN được đếm độc lập sau từng đợt. HTTP 500 là lỗi máy chủ, HTTP 429 là yêu cầu bị giới hạn tần suất. Mốc 5 giây dùng để mô tả trải nghiệm chờ.

### Thời gian chờ của các lượt thành công

| Gửi | IP | P50 (giây) | P95 (giây) | P99 (giây) | Chậm nhất (giây) |
|---:|---|---:|---:|---:|---:|
| 1 | Riêng | 1,796 | 1,796 | 1,796 | 1,796 |
| 10 | Riêng | 2,744 | 3,077 | 3,077 | 3,077 |
| 50 | Riêng | 5,554 | 6,562 | 6,614 | 6,614 |
| 100 | Riêng | 10,517 | 12,453 | 12,651 | 12,691 |
| 1.000 | Riêng | 13,947 | 16,384 | 16,801 | 16,911 |
| 1.000 | Chung | 1,988 | 2,130 | 2,130 | 2,130 |

P50 là trung vị. P95 và P99 cho biết thời gian lần lượt 95% và 99% số lượt thành công đã nhận được phản hồi, tính từ khi phát cả đợt. Các phản hồi lỗi nhanh được tách ra để tránh làm thời gian chờ trông ngắn hơn thực tế.

### Hai cách tạo tải

- **Kết nối mở sẵn.** Mở trước 1.000 kết nối TCP trên localhost, sau đó phát đồng loạt 1.000 yêu cầu HTTP. Bài thử IP riêng ghi nhận 1000 yêu cầu đến Express trong 353 ms. Bài thử IP chung ghi nhận 1000 trong 280 ms. Không tính thời gian mở TCP vào hai mốc này.
- **Mở TCP và đăng nhập cùng lúc.** Hai lần phát ban đầu đều có 768 kết nối bị từ chối tại localhost (ECONNREFUSED). Mỗi lần chỉ 232 yêu cầu tới máy chủ, 134 thành công và 98 lỗi P2024. Tổng thời gian lần lượt 17,682 và 17,079 giây. Không dùng hai đợt này để suy ra kết quả xử lý 1.000 yêu cầu trong Express. Các mốc 1–100 cũng bao gồm thời gian mở TCP.
- **Giới hạn kết luận.** 100 là mốc cao nhất đã thử và đăng nhập đủ toàn bộ khi dùng IP riêng. Không đo các mốc trung gian giữa 100 và 1.000. Chưa xác định ngưỡng tối đa hay khả năng phục vụ liên tục.

### Môi trường và phạm vi

Node.js 22.20.0, Intel Core i5-11400H, Prisma qua PgBouncer với 13 kết nối. Trình tạo tải và Express chạy cùng tiến trình, dùng HTTP localhost đến POST /api/auth/login. Dùng 1.000 tài khoản giả với mật khẩu hợp lệ và khóa ký JWT riêng cho phép thử. Máy chủ mô phỏng IP riêng hoặc chung cho từng yêu cầu trong môi trường kiểm thử. Giữ nguyên bcrypt với hệ số 10, giới hạn đăng nhập 10 lượt/IP/phút và giới hạn chung 100 yêu cầu/IP/15 phút. Không thử trên trang công khai. Không tính tải Dashboard, tốc độ mạng điện thoại hoặc thời gian khởi tạo tài khoản. Mỗi lần chạy dùng một lược đồ tạm tách biệt trên DB test.

## 2. Nhập Excel theo lô

Số liệu sử dụng lại từ lần đo import cùng ngày. Hai chức năng được thử riêng, không chạy đồng thời.

Tệp XLSX 6.536.794 byte, 1.000 lớp, 100 giảng viên, 40.000 sinh viên, mỗi sinh viên đăng ký 5 lớp. Dòng được xếp theo sinh viên. Gọi trực tiếp hàng đợi import của backend, không tính thời gian tải file từ máy người dùng. Đo một lần trên schema trống.

| Chỉ số | Kết quả |
|---|---:|
| Đọc và kiểm tra | 4,954 giây |
| Ghi 210 lô | 386,957 giây |
| Tổng | 391,911 giây |
| Tốc độ trung bình, tính cả dòng lớp | 513 dòng/giây |
| Tài khoản sinh viên mới | 40.000 |
| Hồ sơ sinh viên trong DB | 40.000 |
| Lượt ghi danh trong DB | 200.000 |
| Dòng bỏ qua | 0 |
| Bộ nhớ RSS cao nhất của tiến trình Node lấy mẫu mỗi 100 ms | 167 MB |

| Số lô đã ghi | Tổng số dòng đã xử lý | Giây từ khi bắt đầu ghi | Dung lượng toàn DB (MB) |
|---:|---:|---:|---:|
| 20 | 11.000 | 39,90 | 25 |
| 40 | 31.000 | 74,11 | 36 |
| 60 | 51.000 | 109,57 | 46 |
| 80 | 71.000 | 144,39 | 58 |
| 100 | 91.000 | 179,47 | 68 |
| 120 | 111.000 | 214,70 | 80 |
| 140 | 131.000 | 250,16 | 91 |
| 160 | 151.000 | 285,53 | 101 |
| 180 | 171.000 | 328,27 | 112 |
| 200 | 191.000 | 368,43 | 123 |
| 210 | 201.000 | 386,96 | 129 |

Các con số đo trong điều kiện trên. File 200.000 sinh viên khác nhau, dữ liệu trộn thứ tự, cơ sở dữ liệu đã có nhiều bản ghi hoặc backend triển khai ở vùng khác có thể cho kết quả khác.

Có 10 lô lớp và 200 lô sinh viên. Ngoài hồ sơ và lượt ghi danh, hệ thống tạo 100 tài khoản giảng viên và 15.000 buổi học. Dung lượng toàn DB tăng từ 12,58 MB lên 128,54 MB khi còn dữ liệu thử. Ghi vào DB chiếm khoảng 98,7% tổng thời gian.

## 3. Điểm danh sau tối ưu

Kết quả từ đợt đo QR/OTP trước đó, khi sinh viên đã có JWT. Với IP riêng, ba lần gửi cùng phiên đều lưu đủ 100/100, lần lượt mất 2,877, 2,864 và 2,872 giây. Với IP chung, lưu đủ 100/100 trong 3,927 giây, trong đó 99 lượt bị gắn cờ trùng IP. Kết quả này không bao gồm bước đăng nhập.

## 4. Ưu tiên xử lý

1. Đo riêng thời gian chờ kết nối, truy vấn hồ sơ, so khớp bcrypt và ghi nhật ký. Kiểm thử các mốc 150, 200, 300 và 500 với nhiều lần lặp, theo dõi cả tỷ lệ thành công lẫn P95.
2. Kiểm tra cách điều tiết hàng đợi và số truy vấn mỗi lần đăng nhập trước khi thay đổi số kết nối. Đối chiếu số JWT trả về với số nhật ký ghi thành công ở mọi đợt.
3. Với lớp dùng chung Wi-Fi, đánh giá chính sách giới hạn theo tài khoản kết hợp IP và số lần đăng nhập sai. Giữ biện pháp chống dò mật khẩu. Trong khi chờ, nên đăng nhập theo nhóm trước giờ điểm danh.

Đã xác nhận dọn các lược đồ thử sau khi đo. Báo cáo chỉ chứa số liệu tổng hợp.
