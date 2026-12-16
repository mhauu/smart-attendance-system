# Hướng dẫn Sử dụng Hệ thống EduIntelligence

Chào mừng bạn đến với **EduIntelligence** — Cổng Quản lý Điểm danh Sinh viên & Cảnh báo Học vụ Thông minh.  
Truy cập hệ thống tại `http://localhost:5173` (khi chạy trên máy local).

---

## 1. Đăng nhập & Tài khoản mẫu

Tại màn hình đăng nhập, bạn có thể nhập email/mật khẩu hoặc nhấn trực tiếp vào các nút **Tài khoản mẫu** để đăng nhập nhanh theo từng vai trò:

| Vai trò | Email | Mật khẩu | Quyền hạn chính |
| :--- | :--- | :--- | :--- |
| **Phòng Đào tạo** | `admin@school.edu.vn` | `Admin@123` | Giám sát toàn trường, xem phân tích học vụ, xử lý cảnh báo, xuất Excel/CSV |
| **Giảng viên** | `gv.hung@school.edu.vn` | `Teacher@123` | Điểm danh lớp phụ trách, xem ma trận 15 tuần, xử lý cảnh báo, xuất sổ điểm danh |
| **Giảng viên** | `gv.mai@school.edu.vn` | `Teacher@123` | Quản lý và điểm danh lớp Cơ sở dữ liệu (`IT002.N12`) |
| **Sinh viên** | `sv.an@school.edu.vn` | `Student@123` | Xem tỷ lệ chuyên cần cá nhân, số buổi vắng còn lại và cảnh báo của bản thân |
| **Sinh viên** | `sv.cuong@school.edu.vn` | `Student@123` | Tài khoản mẫu sinh viên đang ở mức cảnh báo **Nguy cơ cao** |
| **Sinh viên** | `sv.dung@school.edu.vn` | `Student@123` | Tài khoản mẫu sinh viên đã **Bị cấm thi** |

> Thanh điều hướng bên trái (Sidebar) và giao diện trang chủ sẽ tự động thay đổi phù hợp với vai trò của tài khoản đang đăng nhập.

**Tự đăng xuất dành cho sinh viên**

Sau 3 phút không thao tác (mặc định), hệ thống đưa bạn về màn hình đăng nhập. Gõ phím, dùng chuột, cuộn hoặc chạm trên một tab của cùng phiên sẽ tính lại thời gian cho các tab còn lại. Tải lại trang, chuyển tab và các lần tải thông báo tự động không kéo dài phiên. Nếu máy ngủ quá hạn, bạn cần đăng nhập lại khi quay về trang. Hãy lưu nội dung đang nhập trước khi rời máy.

Quản trị viên và giảng viên tiếp tục dùng thời hạn đăng nhập hiện có.

---

## 2. Hướng dẫn cho Giảng viên & Phòng Đào tạo

### 2.1 Bảng điều khiển & Khuôn viên 3D Tương tác
Ngay khi đăng nhập, bạn sẽ thấy **Khuôn viên Đại học 3D**:
- **Xoay & Thu phóng**: Giữ chuột trái kéo để xoay góc nhìn; cuộn con lăn chuột để phóng to/thu nhỏ.
- **Điều hướng nhanh**: Di chuột lên các tòa nhà để xem chức năng và **nhấp trực tiếp** vào tòa nhà để mở nhanh trang tương ứng (Điểm danh, Lớp học phần, Phân tích, Cảnh báo học vụ).
- Phía dưới là **Thanh tiến độ Học kỳ 15 tuần**, **Chỉ số tổng quan học vụ**, **Danh sách lớp học phần** và các **Cảnh báo chưa xử lý**.

### 2.2 Điểm danh Sinh viên (2 Chế độ)
Vào mục **Điểm danh** trên thanh bên (hoặc nhấn **Mở sổ điểm danh** từ trang **Lớp học phần**):

#### Chế độ A — Điểm danh Buổi học
1. Chọn **Lớp học phần** và **Tuần học** cần điểm danh. Các tuần đã lưu sẽ hiển thị dấu `✓ (Đã điểm danh)`.
2. Sử dụng nút **Tất cả có mặt** để đánh dấu nhanh cả lớp, sau đó điều chỉnh lại những sinh viên đi trễ hoặc vắng:
   - **Có mặt**: Tham gia đầy đủ.
   - **Đi trễ**: Ghi nhận đi muộn.
   - **Có phép**: Vắng có lý do hợp lệ. Chỉ số buổi vượt hạn mức nghỉ phép của môn mới tính vào ngưỡng cấm thi.
   - **Vắng**: Vắng không phép *(tính vào ngưỡng cảnh báo và cấm thi)*.
3. Nhập **Ghi chú lý do** nếu cần và nhấn **Lưu thay đổi (n)**. Số trong ngoặc là số sinh viên cần lưu, kể cả những dòng chưa từng được điểm danh. Khi lưu lần đầu, hãy kiểm tra cả những dòng mặc định **Có mặt**.
4. Sau khi đã đóng phiên QR/OTP, bạn vẫn có thể chuyển một sinh viên từ **Vắng** sang **Có mặt** hoặc **Đi trễ** và nhấn **Lưu thay đổi (1)**. Hệ thống xóa ghi chú vắng tự động, giữ ghi chú riêng và tính lại các tuần bị ảnh hưởng.
5. Cảnh báo hết hiệu lực sẽ chuyển sang **Đã xử lý**. Nếu tổng số buổi vắng tính đến buổi mới nhất xuống dưới ngưỡng cấm thi, hệ thống gỡ lệnh cấm thi do vắng học. Sinh viên vẫn có thể còn cảnh báo ở mức nhẹ hơn.

#### Chế độ B — Ma trận 15 Tuần (`W01` – `W15`)
1. Nhấn chuyển sang tab **Ma trận 15 Tuần** ở góc trên bên phải.
2. Bảng hiển thị toàn bộ sinh viên theo hàng dọc và 15 tuần học theo hàng ngang với ký hiệu màu trực quan (`✓` Có mặt, `T` Đi trễ, `P` Có phép, `V` Vắng, `–` Chưa ghi).
3. Bạn có thể lọc theo **tên/mã sinh viên**, **trạng thái nguy cơ/cấm thi**, hoặc thu gọn theo **nửa đầu kỳ / nửa cuối kỳ**.
4. **Thao tác nhanh**: Nhấp vào bất kỳ ô tuần học đã điểm danh nào (hoặc dùng phím mũi tên `↑ ↓ ← →` rồi nhấn `Enter`/`Space`) để mở cửa sổ xem chi tiết và chỉnh sửa lại trạng thái điểm danh của riêng sinh viên đó.

### 2.3 Trung tâm Cảnh báo Học vụ Sớm
Vào mục **Cảnh báo học vụ** (hoặc biểu tượng chuông trên thanh tiêu đề):
- Xem thống kê 4 nhóm cảnh báo: **Cấm thi**, **Nguy cơ cao**, **Nguy cơ bỏ học**, **Nhắc nhở**.
- Lọc danh sách theo mức độ, trạng thái xử lý hoặc tìm theo mã sinh viên/mã lớp.
- Nhấp vào một dòng bất kỳ để xem chi tiết lý do kích hoạt và nhấn **Đánh dấu Đã xử lý** sau khi đã nhắc nhở/làm việc với sinh viên.

### 2.4 Phân tích Học vụ & Xuất Báo cáo
- **Phân tích học vụ**: Xem 4 biểu đồ và bảng chẩn đoán từ hệ thống gồm *Môn học có vấn đề*, *Giảng viên & Lớp học phần (Midterm Drop-off)*, *Xu thế chuyên cần qua 15 tuần*, và *Tác động của ca học*.
- **Báo cáo & Xuất file**:
  - Tải **Danh sách Sinh viên Cấm thi** dưới dạng **Excel (`.xlsx`)** hoặc **CSV (UTF-8 BOM)**.
  - Chọn lớp học phần và tải **Sổ Ma trận Điểm danh 15 Tuần (`.xlsx`)** phục vụ lưu trữ và báo cáo Hội đồng đào tạo.

### 2.5 Danh bạ Sinh viên
Vào mục **Sinh viên**, nhập mã SV hoặc họ tên vào ô tìm kiếm, sau đó nhấn vào dòng sinh viên để mở **Hồ sơ Chuyên cần** hiển thị chi tiết tỷ lệ đi học và số buổi vắng ở từng môn.

### 2.6 Tạo tài khoản giảng viên và sinh viên khi import Excel
1. Trong tài khoản Phòng Đào tạo, mở **Import Excel (2 Sheet)**, tải file mẫu rồi điền thông tin lớp ở sheet 1 và danh sách sinh viên ở sheet 2.
2. Chọn file, kiểm tra bản xem trước và nhấn **Xác nhận Import dữ liệu**. Hệ thống tạo tài khoản còn thiếu cho giảng viên và sinh viên, kể cả khi đã có hồ sơ. Nếu đã có tài khoản cùng email, đúng vai trò và chưa gắn với hồ sơ nào, hệ thống sẽ liên kết tài khoản đó và giữ nguyên mật khẩu.
3. Xem số **Tài khoản GV mới**, **Tài khoản SV mới** và các dòng cảnh báo. Nếu email thuộc về người khác hoặc sai vai trò, hệ thống bỏ qua dòng đó. Kiểm tra lại mã và email trước khi nhập lại.

Giảng viên đăng nhập bằng `EmailGV`, sinh viên dùng `EmailSV`. Nếu để trống, hệ thống dùng mã tương ứng viết thường kèm `@school.edu.vn`, ví dụ `gv005@school.edu.vn` hoặc `sv220001@school.edu.vn`. Với hồ sơ cũ, hệ thống ưu tiên email đã lưu. Mật khẩu mặc định chỉ áp dụng cho tài khoản mới và được hiển thị trong kết quả import.

#### Theo dõi file lớn
- Dùng `.xlsx` cho file lớn, tối đa 50 MB. Định dạng `.xls` cũ hỗ trợ tối đa 5 MB. Để giữ số 0 đầu mã sinh viên, đặt cột mã ở dạng văn bản trong Excel.
- Sau khi tải lên, bạn có thể chuyển trang. Hệ thống đọc file ở chế độ nền, hiển thị tối đa 20 dòng mẫu mỗi sheet cùng tổng số dòng hợp lệ và tối đa 100 lỗi đầu tiên. Nhấn **Xác nhận Import dữ liệu** trong vòng một giờ để bắt đầu ghi.
- Mở lại **Import Excel (2 Sheet)** bằng cùng tài khoản để xem tiến độ. Tổng số dòng gồm hai sheet, không tính tiêu đề. Số dòng đã xử lý tính cả các dòng bị bỏ qua và cập nhật sau từng lô, tối đa 100 dòng lớp hoặc 1.000 dòng sinh viên. Xem riêng số lượt ghi danh và số tài khoản mới.
- **Dừng import** sẽ chờ lô đang chạy kết thúc. Các lô đã lưu vẫn còn trong cơ sở dữ liệu. Nếu một lô lỗi, hệ thống hủy các thay đổi của lô đó rồi dừng. Kiểm tra kết quả trước khi nhập lại. Kết quả gần nhất được giữ một giờ hoặc đến khi chọn file mới.
- Nếu backend khởi động lại, tác vụ đang chạy sẽ bị gián đoạn. Kiểm tra các lô đã lưu rồi tải lại file để tiếp tục. Hệ thống kiểm tra các tài khoản và lượt ghi danh đã có để tránh tạo trùng.

### 2.7 Đóng phiên điểm danh QR/OTP
Nhấn **Đóng & Đánh vắng SV chưa điểm danh** để chốt buổi học hoặc **Đóng phiên không lưu** để hủy các lượt điểm danh của phiên. Trong lúc xử lý, nút vừa chọn hiển thị vòng xoay nhỏ và cả hai nút tạm khóa. Hãy chờ trạng thái **Đã đóng** hoặc thông báo lỗi.

---

## 3. Hướng dẫn cho Sinh viên

1. Đăng nhập bằng tài khoản sinh viên (ví dụ `sv.an@school.edu.vn` / `Student@123`).
2. Tại **Bảng điều khiển**, bạn sẽ thấy thẻ tiến độ của từng môn học đang theo học:
   - **Tỷ lệ chuyên cần (%)** và thanh tiến độ trực quan.
   - Số buổi **Có mặt**, **Đi trễ**, và **Vắng / Tối đa cho phép**.
   - Nhãn **CẤM THI** sẽ xuất hiện nổi bật nếu bạn vắng không phép vượt quá quy định ($\ge 20\%$ số buổi học).
3. Vào mục **Cảnh báo học vụ** hoặc **Lớp học phần** để theo dõi chi tiết các nhắc nhở và lịch học của mình.
