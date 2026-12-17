# Tài liệu Hướng dẫn Dành cho Lập trình viên (DEV_GUIDE)

Tài liệu này mô tả chi tiết kiến trúc hệ thống **EduIntelligence (University Academic Intelligence System)**, cấu trúc mã nguồn, lược đồ cơ sở dữ liệu, danh sách API, thuật toán cảnh báo học vụ, quy chuẩn giao diện và quy trình phát triển/kiểm thử.

---

## 1. Kiến trúc Tổng thể

Hệ thống gồm 2 ứng dụng tách biệt giao tiếp qua REST API định dạng JSON:

| Thành phần | Công nghệ chính | Cổng mặc định | Vai trò |
| :--- | :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Zustand, Axios, Recharts, Three.js (`@react-three/fiber`, `@react-three/drei`) | `5173` | Giao diện cổng đào tạo, Khuôn viên 3D tương tác, Điểm danh Session & Matrix 15 tuần, Biểu đồ phân tích, Xuất file |
| **Backend** | Node.js, Express, TypeScript, Prisma ORM, JWT, Zod, `xlsx` | `5000` | Xác thực RBAC, API học vụ `/api/*`, Engine đánh giá cảnh báo học vụ, Tổng hợp analytics, Sinh Excel/CSV |
| **Database** | PostgreSQL (Supabase Cloud hoặc Local) | `5432` | Lưu trữ quan hệ toàn bộ dữ liệu đào tạo, điểm danh và cảnh báo |

- Trong môi trường dev, `frontend/vite.config.ts` cấu hình proxy `/api` → `http://localhost:5000`.
- Frontend lưu JWT Access Token tại `localStorage.getItem('token')`. `frontend/src/api/client.ts` tự động gắn header `Authorization: Bearer <token>` và tự động đăng xuất + chuyển về `/login` khi gặp HTTP `401`.

---

## 2. Cấu trúc Thư mục

```text
.
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # Định nghĩa 13 bảng dữ liệu học vụ
│   │   └── seed.ts                # Dữ liệu mẫu (Admin, 4 GV, 20 SV, 4 lớp, 15 tuần)
│   ├── src/
│   │   ├── controllers/           # academic, analytics, attendance, auth, report, warning
│   │   ├── middlewares/           # authenticate.ts, authorize.ts, errorHandler.ts
│   │   ├── routes/                # Định tuyến /api/auth, /academic, /attendance, /warnings, /analytics, /reports
│   │   ├── services/              # Nghiệp vụ & thuật toán (warning.service.ts, analytics.service.ts, ...)
│   │   ├── types/                 # express.d.ts (req.user với teacherId / studentId)
│   │   ├── utils/                 # jwt.utils.ts, response.utils.ts
│   │   └── app.ts                 # Khởi tạo Express, CORS, Rate Limiter, Error Handler
│   └── tests/
│       └── academic_warning.test.ts  # Unit test Vitest cho thuật toán cảnh báo
│
├── frontend/
│   ├── src/
│   │   ├── api/client.ts          # Axios instance + interceptors
│   │   ├── components/
│   │   │   ├── AttendanceMatrix.tsx   # Ma trận điểm danh 15 tuần (W01-W15) + modal sửa từng ô
│   │   │   ├── Campus3DScene.tsx      # Khuôn viên 3D tương tác (Three.js + R3F + Drei)
│   │   │   ├── Layout.tsx             # Shell chính (Sidebar + Navbar + Outlet)
│   │   │   ├── LoadingSpinner.tsx
│   │   │   ├── Navbar.tsx             # Breadcrumb, học kỳ, thông báo cảnh báo, menu tài khoản
│   │   │   ├── ProtectedRoute.tsx     # Chặn route theo JWT & allowedRoles
│   │   │   ├── SemesterProgress.tsx   # Thanh tiến độ học kỳ 15 tuần
│   │   │   ├── Sidebar.tsx            # Thanh điều hướng Deep Navy theo RBAC
│   │   │   └── StatusBadge.tsx        # Nhãn trạng thái điểm danh & cảnh báo
│   │   ├── pages/                 # Login, Dashboard, Attendance, Warnings, Analytics, Reports, Students, Classes
│   │   ├── stores/authStore.ts    # Zustand store quản lý user & token
│   │   ├── types/index.ts         # TypeScript interfaces đồng bộ với API
│   │   ├── App.tsx                # Định tuyến + React.lazy code splitting
│   │   └── index.css              # Design tokens CSS variables
│   ├── tailwind.config.js         # Bảng màu academic (sky, coral, yellow, soft-yellow, royal, navy)
│   └── vite.config.ts             # Proxy /api & manualChunks (react, charts, three)
│
├── supabase_academic_schema.sql   # DDL SQL tham khảo cho PostgreSQL/Supabase
├── DEV_GUIDE.md
├── USER_GUIDE.md
└── README.md
```

---

## 3. Cơ sở dữ liệu & Thuật toán Cảnh báo

### 3.1 Các bảng chính (`backend/prisma/schema.prisma`)
- **Tổ chức & Người dùng**: `users`, `faculties`, `teachers`, `students`.
- **Đào tạo**: `semesters`, `courses` (chứa `maxAbsentAllowed`, mặc định 3), `class_sections`, `enrollments` (trạng thái `STUDYING`, `PROHIBITED_EXAM`, `DROPPED`).
- **Điểm danh**: `attendance_sessions` (tuần 1–15, trạng thái `SCHEDULED`/`COMPLETED`), `attendance_records` (`PRESENT`, `LATE`, `EXCUSED_ABSENCE`, `UNEXCUSED_ABSENCE`, `note`, `markedAt`).
- **Cảnh báo & Cấu hình**: `early_warnings` (`YELLOW`, `ORANGE`, `RED`, `DROP_RISK`, `isResolved`), `warning_rule_configs`, `audit_logs`.

### 3.2 Luồng đánh giá Cảnh báo Tự động (`WarningService`)
1. `AttendanceService` kiểm tra sinh viên thuộc lớp rồi lưu các dòng thay đổi bằng một lệnh `INSERT ... ON CONFLICT`. Chỉ API lưu theo lô chốt buổi học thành `COMPLETED`. Dòng không đổi giữ nguyên giờ điểm danh.
2. `WarningService.evaluateClassAttendance(classSectionId, fromWeek, tx, studentIds)` dùng chung giao dịch với thao tác ghi. Thời gian chờ lấy kết nối tối đa 10 giây và thời gian thực thi giao dịch tối đa 30 giây. Khi chốt QR/OTP, hệ thống đánh giá cả lớp.
3. `assessAttendance` đọc các buổi chưa bị hủy theo thứ tự tuần, cộng số buổi vắng không phép với số buổi có phép vượt hạn mức, sau đó tính lại cảnh báo từ tuần sửa trở đi.
   - $\ge$ `maxAbsentAllowed` (mặc định 3 buổi / 15 tuần = 20%) $\rightarrow$ tạo cảnh báo mức `RED` và cập nhật `enrollments.status = 'PROHIBITED_EXAM'`.
   - Nghỉ liên tiếp nhiều tuần theo ngưỡng cấu hình $\rightarrow$ tạo cảnh báo mức `DROP_RISK`.
   - Vắng chạm ngưỡng giữa kỳ $\rightarrow$ tạo cảnh báo mức `ORANGE`.
   - Vắng 1 buổi $\rightarrow$ tạo cảnh báo mức `YELLOW`.

4. Cảnh báo không còn phù hợp được đánh dấu `isResolved` với tiền tố `[Tự gỡ sau khi cập nhật điểm danh]`. Cảnh báo được mở lại nếu vi phạm tái diễn. Hệ thống giữ quyết định xử lý thủ công nếu mức cảnh báo và số buổi vắng không đổi.
5. `examStatusChange` dùng tổng số buổi vắng của toàn học phần. Hệ thống nhận diện lệnh cấm do chuyên cần bằng dòng cuối `Cấm thi do vắng N buổi` trong ghi chú hoặc bằng cảnh báo đỏ nếu dữ liệu cũ thiếu ghi chú. Khi đủ điều kiện, trạng thái trở về `STUDYING`. Các ghi chú khác và trạng thái `DROPPED` được giữ nguyên.

---

### 3.3 Điểm danh QR/OTP đồng thời

- `POST /api/checkin/student/submit` nhận từng lượt quét. Middleware xác minh JWT và gom truy vấn hồ sơ trong 100 ms. Trạng thái tài khoản lấy từ DB cho từng đợt. Với hai API sinh viên `active` và `submit`, yêu cầu có JWT sinh viên hợp lệ dùng hạn mức theo tài khoản. Các yêu cầu khác vẫn dùng hạn mức theo IP.
- Backend gom lượt gửi cùng phiên trong 60 ms và xử lý tối đa 200 lượt mỗi lô. Nếu thiếu mã phiên, hệ thống tìm phiên theo OTP và lớp mà sinh viên đã ghi danh. Bên trong giao dịch, hệ thống xác minh lại mã và tư cách thành viên. Thời điểm nhận tại service dùng để kiểm tra OTP và tính đi trễ. Phiên phải còn mở và chưa hết hạn tại thời điểm lấy được khóa.
- Mỗi tiến trình xử lý tuần tự các lô cùng phiên. Khóa PostgreSQL trên dòng phiên vẫn điều phối các tiến trình khác nhau và thao tác đóng phiên. Giữ cấu hình pool hiện có. Mỗi lô dùng một kết nối trong lúc ghi. Hàng đợi trong bộ nhớ có giới hạn và trả HTTP 503 khi quá tải.
- OTP sai, sinh viên ngoài lớp hoặc lượt trùng chỉ ảnh hưởng yêu cầu tương ứng. IP và thiết bị được so sánh với các bản ghi liên quan trong DB và những lượt vừa chấp nhận trong cùng lô. Khi kiểm tra IP được bật, các sinh viên dùng chung mạng có thể bị gắn cờ dù thiết bị khác nhau.
- Các bản ghi, vi phạm và lịch sử phục hồi được lưu cùng giao dịch. Nếu xảy ra lỗi ghi hoặc cạnh tranh với chỉnh sửa thủ công, giao dịch hoàn tác cả lô. Chỉ trả thành công sau khi commit. Khi kết nối bị gián đoạn, kiểm tra trạng thái điểm danh trước khi gửi lại.

## 4. Tham chiếu REST API (`/api`)

Tất cả route (trừ `/api/auth/login`) yêu cầu header `Authorization: Bearer <token>`.

### 4.1 Authentication (`/api/auth`)
- `POST /api/auth/login` — Đăng nhập (`{ email, password }`), trả về `{ user, accessToken, refreshToken }`.
- Với sinh viên, phản hồi đăng nhập có thêm `idleTimeoutMs`. Đặt `STUDENT_IDLE_MINUTES` trong `backend/.env` (số nguyên từ 1 đến 1440, mặc định 3) rồi khởi động lại backend để thay đổi. Các vai trò khác dùng `JWT_ACCESS_EXPIRES_IN` và `JWT_REFRESH_EXPIRES_IN` như trước.
- `POST /api/auth/refresh` nhận `{ refreshToken, idleForMs }`. Trình duyệt chỉ gia hạn khi sinh viên có thao tác mới, gộp các thao tác liên tiếp và gửi thời gian đã trôi qua từ lần cuối. Server cấp lại cả hai mã cho phần thời gian còn lại. Các yêu cầu xem thông báo định kỳ không gia hạn phiên.
- Khi triển khai, cập nhật backend trước frontend. Phiên sinh viên lưu từ bản cũ thiếu thông tin thời gian sẽ yêu cầu đăng nhập lại một lần. Để kiểm thử nhanh, dùng `STUDENT_IDLE_MINUTES=1` trên máy thử, đăng nhập sinh viên, để yên một phút rồi kiểm tra lại với tài khoản giảng viên.
- `POST /api/auth/logout` — Đăng xuất.
- `GET /api/auth/me` — Lấy thông tin người dùng hiện tại kèm `teacherProfile` / `studentProfile`.

### 4.2 Academic (`/api/academic`)
- `GET /api/academic/semesters` — Danh sách học kỳ.
- `GET /api/academic/classes` — Danh sách lớp học phần (tự động lọc theo GV hoặc SV đang đăng nhập).
- `GET /api/academic/classes/:id` — Chi tiết lớp học phần, danh sách SV (`enrollments`) và 15 buổi học (`sessions`).
- `GET /api/academic/students?search=...` — Danh bạ sinh viên (Admin/Teacher).
- `GET /api/academic/students/:id/profile` — Hồ sơ chuyên cần chi tiết theo từng môn của sinh viên.

### 4.3 Attendance (`/api/attendance`) — *(ADMIN, TEACHER)*
- `GET /api/attendance/session/:sessionId` — Lấy danh sách điểm danh của một buổi học.
- `POST /api/attendance/session/:sessionId/batch` — Lưu các dòng mới hoặc đã thay đổi (`{ records: [{ studentId, status, note }] }`).
- `POST /api/attendance/session/:sessionId/single` — Cập nhật 1 sinh viên trong buổi học (dùng cho modal sửa ô trong Ma trận 15 tuần).

### 4.4 Warnings (`/api/warnings`)
- `GET /api/warnings?warningLevel=...&isResolved=...` — Danh sách cảnh báo (SV chỉ xem được cảnh báo của chính mình).
- `GET /api/warnings/summary` — Thống kê số lượng cảnh báo theo 4 mức độ.
- `PATCH /api/warnings/:id/resolve` — Đánh dấu đã xử lý/nhắc nhở *(ADMIN, TEACHER)*.

### 4.5 Analytics & Reports (`/api/analytics`, `/api/reports`) — *(ADMIN, TEACHER)*
- `GET /api/analytics/overview` — KPI tổng quan toàn hệ thống.
- `GET /api/analytics/problematic-courses` — Phân tích môn học có tỷ lệ vắng/trễ cao và kiến nghị.
- `GET /api/analytics/problematic-teachers-classes` — Phân tích lớp/GV (Midterm Drop-off).
- `GET /api/analytics/trends` — Xu thế chuyên cần qua từng tuần học.
- `GET /api/analytics/time-slots` — Tác động của ca học (sáng/trưa/chiều).
- `GET /api/reports/prohibited-excel` — Tải danh sách SV cấm thi (`.xlsx`).
- `GET /api/reports/prohibited-csv` — Tải danh sách SV cấm thi (`.csv` UTF-8 BOM).
- `GET /api/reports/class-matrix/:classSectionId` — Tải sổ ma trận điểm danh 15 tuần của lớp (`.xlsx`).

---

## 5. Hệ thống Giao diện & Tối ưu Frontend

- **Design Tokens (`frontend/tailwind.config.js` & `src/index.css`)**:
  - `academic-navy` (`#24305E`): Sidebar, tiêu đề chính, header bảng.
  - `academic-royal` (`#374785`): Nút hành động chính, trạng thái điều hướng active.
  - `academic-sky` (`#A8D0E6`): Nền Khuôn viên 3D Hero, khối thông tin nổi bật.
  - `academic-coral` (`#F76C6C`): Điểm nhấn cảnh báo quan trọng, trạng thái vắng/cấm thi.
  - `academic-soft-yellow` (`#F8E9A1`): Tiến độ học kỳ, highlight thông tin học vụ.
- **Tối ưu hiệu năng (`frontend/vite.config.ts` & `src/App.tsx`)**:
  - Lazy-load toàn bộ các trang sau đăng nhập, `Campus3DScene`, và `AttendanceMatrix` bằng `React.lazy` + `Suspense`.
  - Tách bundle bằng `manualChunks`: `react-vendor`, `charts-vendor` (`recharts`), `three-vendor` (`three`, `@react-three/fiber`, `@react-three/drei`).

---

## 6. Lệnh phát triển, Build & Kiểm thử

```bash
# Kiểm tra & build Backend (TypeScript -> dist/)
npm --prefix backend run build

# Chạy Unit Test thuật toán cảnh báo (Vitest)
npm --prefix backend run test

# Nạp lại dữ liệu mẫu vào PostgreSQL
npm --prefix backend run seed

# Kiểm tra TypeScript & build Production Frontend (dist/)
npm --prefix frontend run build
```

> **Lưu ý phát triển**: Trong `backend/src/app.ts`, rate limiter tự động bỏ qua khi `NODE_ENV=development` để thuận tiện cho việc kiểm thử liên tục trên môi trường local.

## 7. Import Excel theo lô

Các API dưới đây yêu cầu quyền ADMIN. Triển khai frontend và backend cùng phiên bản vì bước xác nhận dùng mã tác vụ thay cho file.

| API | Hành vi |
|---|---|
| `POST /api/import/preview` | Nhận multipart `file`, trả HTTP 202 và mã `data.id`. Worker kiểm tra file và lưu các lô vào thư mục tạm ngoài `/uploads`. |
| `GET /api/import/current` | Trả tác vụ gần nhất của người gọi hoặc `null`. Giao diện kiểm tra sau mỗi 1,5 giây khi đang xử lý. |
| `POST /api/import/execute` | Nhận JSON gồm `jobId` và `semesterId` tùy chọn khi trạng thái là `ready`. Trả HTTP 202. |
| `POST /api/import/:id/cancel` | Yêu cầu dừng ghi sau lô hiện tại. |

Hàng đợi chạy tuần tự trên một tiến trình Node. Bản xem trước và kết quả hết hạn sau một giờ. Mỗi lô ghi tài khoản, hồ sơ và dữ liệu lớp hoặc ghi danh trong một giao dịch Prisma. Bộ đếm chỉ cập nhật sau khi giao dịch thành công. Dòng lỗi đã phát hiện ở bước đọc được tính ngay khi xác nhận.

Trạng thái nằm trong bộ nhớ và các lô nằm trên ổ đĩa tạm của máy chạy backend. Chạy một instance trong cấu hình hiện tại. Nếu cần chạy nhiều instance hoặc tự phục hồi khi khởi động lại, cần chuyển hàng đợi và file sang nơi lưu trữ dùng chung có khả năng khôi phục.
