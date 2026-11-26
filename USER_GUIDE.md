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
   - **Có phép**: Vắng có lý do hợp lệ *(không tính vào số buổi vắng để cấm thi)*.
   - **Vắng**: Vắng không phép *(tính vào ngưỡng cảnh báo và cấm thi)*.
3. Nhập **Ghi chú lý do** (nếu cần) và nhấn **Lưu điểm danh**. Hệ thống sẽ tự động cập nhật dữ liệu cảnh báo học vụ ngay lập tức.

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

---

## 3. Hướng dẫn cho Sinh viên

1. Đăng nhập bằng tài khoản sinh viên (ví dụ `sv.an@school.edu.vn` / `Student@123`).
2. Tại **Bảng điều khiển**, bạn sẽ thấy thẻ tiến độ của từng môn học đang theo học:
   - **Tỷ lệ chuyên cần (%)** và thanh tiến độ trực quan.
   - Số buổi **Có mặt**, **Đi trễ**, và **Vắng / Tối đa cho phép**.
   - Nhãn **CẤM THI** sẽ xuất hiện nổi bật nếu bạn vắng không phép vượt quá quy định ($\ge 20\%$ số buổi học).
3. Vào mục **Cảnh báo học vụ** hoặc **Lớp học phần** để theo dõi chi tiết các nhắc nhở và lịch học của mình.
