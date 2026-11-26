# EduIntelligence — University Academic Intelligence System

**Hệ thống Quản lý Điểm danh Sinh viên & Phân tích Cảnh báo Học vụ Thông minh**

EduIntelligence là nền tảng web toàn diện dành cho trường đại học, hỗ trợ Giảng viên điểm danh theo tuần học và ma trận 15 tuần, Phòng Đào tạo giám sát chuyên cần qua Khuôn viên 3D tương tác, tự động phát hiện sớm sinh viên có nguy cơ cấm thi hoặc bỏ học, phân tích nguyên nhân bất thường và kết xuất báo cáo chuẩn Excel/CSV.

---

## 1. Tính năng nổi bật

- **Khuôn viên Đại học 3D Tương tác (Interactive 3D Campus Hero)**:
  - Dựng bằng **Three.js + React Three Fiber + Drei** trên trang Tổng quan của Giảng viên và Phòng Đào tạo.
  - Hỗ trợ xoay góc nhìn, thu phóng, di chuột xem tên tòa nhà và nhấp trực tiếp vào từng tòa nhà (Giảng đường, Thư viện, Hành chính học vụ, Tòa nhà chính) để điều hướng nhanh tới các phân hệ.
- **Điểm danh 2 chế độ (Dual-Mode Attendance)**:
  - **Chế độ Buổi học (Session Mode)**: Điểm danh từng tuần học, hỗ trợ đánh dấu nhanh *Tất cả có mặt*, lọc trạng thái, tìm kiếm sinh viên, nhập ghi chú và lưu hàng loạt (`batch`).
  - **Chế độ Ma trận 15 tuần (15-Week Matrix)**: Bảng tổng hợp chuyên cần W01–W15 theo chuẩn spreadsheet (cố định tiêu đề tuần và cột sinh viên), hỗ trợ điều hướng bằng phím mũi tên (`↑ ↓ ← →`), nhấn `Enter`/`Space` để mở trình chỉnh sửa từng ô (`single`).
- **Trung tâm Cảnh báo Học vụ Sớm (Early Warning Engine)**:
  - Tự động kích hoạt và phân loại ngay trên máy chủ sau mỗi lần lưu điểm danh:
    - **Nhắc nhở**: Vắng 1 buổi không phép.
    - **Nguy cơ cao**: Vắng 2 buổi tại mốc giữa kỳ.
    - **Cấm thi**: Vắng không phép $\ge 20\%$ tổng số buổi (mặc định $\ge 3/15$ buổi), đồng thời tự động cập nhật trạng thái học phần sang `PROHIBITED_EXAM`.
    - **Nguy cơ bỏ học**: Vắng không phép liên tiếp nhiều tuần.
- **Phân tích Dữ liệu Học vụ (Academic Analytics)**:
  - Phát hiện **Môn học có vấn đề**, **Giảng viên & Lớp học bất thường (Midterm Drop-off)**, **Xu thế chuyên cần qua 15 tuần**, và **Tác động của ca học** (sáng/trưa/chiều) bằng biểu đồ **Recharts**.
- **Xuất Báo cáo Chuẩn Đào tạo**:
  - Xuất danh sách sinh viên cấm thi ra **Excel (`.xlsx`)** và **CSV (UTF-8 BOM)** hiển thị chuẩn tiếng Việt.
  - Xuất **Sổ Ma trận Điểm danh 15 tuần** theo từng lớp học phần ra Excel.
- **Phân quyền 3 vai trò (RBAC)**:
  - `ADMIN` (Phòng Đào tạo), `TEACHER` (Giảng viên), `STUDENT` (Sinh viên).

---

## 2. Công nghệ sử dụng & Lập luận lựa chọn

| Tầng | Công nghệ | Lý do lựa chọn |
| :--- | :--- | :--- |
| **Frontend Core** | React 18, TypeScript, Vite | Type-safety chặt chẽ, tốc độ HMR và đóng gói nhanh, dễ chia nhỏ chunk (`React.lazy` + `manualChunks`). |
| **Styling & UI** | Tailwind CSS, Lucide React | Xây dựng Design System **Vibrant & Elegant** nhất quán, tối ưu responsive trên desktop/tablet/mobile. |
| **3D Visualization** | Three.js, React Three Fiber, Drei | Tạo trải nghiệm khuôn viên 3D tương tác thật trên trình duyệt (WebGL), tích hợp mượt với vòng đời React. |
| **Charts & State** | Recharts, Zustand, Axios | Recharts tối ưu cho biểu đồ học vụ; Zustand gọn nhẹ quản lý phiên đăng nhập JWT; Axios interceptor tự động gắn token và xử lý HTTP 401. |
| **Backend API** | Node.js, Express, TypeScript, Zod | Hiệu năng I/O tốt cho thao tác điểm danh hàng loạt; Zod kiểm tra dữ liệu đầu vào chặt chẽ ở tầng route/controller. |
| **Database & ORM** | PostgreSQL (Supabase), Prisma ORM | Đảm bảo toàn vẹn quan hệ dữ liệu học vụ (Sinh viên – Lớp học phần – Buổi học – Cảnh báo), sinh type tự động và dễ migrate. |
| **Export & Testing** | SheetJS (`xlsx`), Vitest | Tạo file Excel/CSV trực tiếp trên server; Vitest kiểm thử nhanh logic thuật toán cảnh báo học vụ. |

---

## 3. Cài đặt và Chạy nhanh (Quick Start)

### Yêu cầu môi trường
- Node.js $\ge 18.x$ và npm
- PostgreSQL (Supabase Cloud hoặc PostgreSQL local)

### Các bước chạy

1. **Cài đặt dependencies** (tại thư mục gốc):
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```
2. **Cấu hình biến môi trường Backend**:
   Tạo `backend/.env` dựa trên `backend/.env.example` với `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`.
3. **Đồng bộ CSDL & Nạp dữ liệu mẫu**:
   ```bash
   npm --prefix backend run prisma:generate
   npm --prefix backend run prisma:push
   npm --prefix backend run seed
   ```
4. **Khởi động Backend & Frontend**:
   ```bash
   # Terminal 1 - Backend (http://localhost:5000)
   npm --prefix backend run dev

   # Terminal 2 - Frontend (http://localhost:5173)
   npm --prefix frontend run dev
   ```

---

## 4. Tài khoản kiểm thử

| Vai trò | Email | Mật khẩu | Phạm vi truy cập |
| :--- | :--- | :--- | :--- |
| **Phòng Đào tạo (`ADMIN`)** | `admin@school.edu.vn` | `Admin@123` | Toàn hệ thống, phân tích toàn trường, xuất báo cáo |
| **Giảng viên (`TEACHER`)** | `gv.hung@school.edu.vn` | `Teacher@123` | Lớp phụ trách (`IT001.N11`), điểm danh, cảnh báo, báo cáo |
| **Giảng viên (`TEACHER`)** | `gv.mai@school.edu.vn` | `Teacher@123` | Lớp phụ trách (`IT002.N12`), điểm danh, cảnh báo, báo cáo |
| **Sinh viên (`STUDENT`)** | `sv.an@school.edu.vn` | `Student@123` | Tiến độ chuyên cần cá nhân (chuyên cần tốt) |
| **Sinh viên (`STUDENT`)** | `sv.cuong@school.edu.vn` | `Student@123` | Sinh viên đang có cảnh báo mức Nguy cơ cao |
| **Sinh viên (`STUDENT`)** | `sv.dung@school.edu.vn` | `Student@123` | Sinh viên đã vượt ngưỡng và bị cấm thi |

---

## 5. Tài liệu chi tiết

- Dành cho lập trình viên: [DEV_GUIDE.md](DEV_GUIDE.md)
- Dành cho người dùng cuối: [USER_GUIDE.md](USER_GUIDE.md)
