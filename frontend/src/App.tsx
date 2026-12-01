import React, { useEffect, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoadingSpinner } from './components/LoadingSpinner';
import { LoginPage } from './pages/LoginPage';

const DashboardPage = React.lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AttendancePage = React.lazy(() =>
  import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const WarningsPage = React.lazy(() =>
  import('./pages/WarningsPage').then((m) => ({ default: m.WarningsPage }))
);
const ClassesPage = React.lazy(() =>
  import('./pages/ClassesPage').then((m) => ({ default: m.ClassesPage }))
);
const StudentListPage = React.lazy(() =>
  import('./pages/StudentListPage').then((m) => ({ default: m.StudentListPage }))
);
const AnalyticsPage = React.lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const ReportsPage = React.lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const LeaveRequestsPage = React.lazy(() =>
  import('./pages/LeaveRequestsPage').then((m) => ({ default: m.LeaveRequestsPage }))
);
const ScheduleChangesPage = React.lazy(() =>
  import('./pages/ScheduleChangesPage').then((m) => ({ default: m.ScheduleChangesPage }))
);
const SmartCheckinPage = React.lazy(() =>
  import('./pages/SmartCheckinPage').then((m) => ({ default: m.SmartCheckinPage }))
);
const ImportDataPage = React.lazy(() =>
  import('./pages/ImportDataPage').then((m) => ({ default: m.ImportDataPage }))
);

export const App: React.FC = () => {
  const { loadUser } = useAuthStore();

  useEffect(() => {
    loadUser();
  }, []);

  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingSpinner message="Đang tải giao diện..." />}>
        <Routes>
          {/* Đường dẫn công khai */}
          <Route path="/login" element={<LoginPage />} />

          {/* Ứng dụng sau khi xác thực */}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/classes" element={<ClassesPage />} />
              <Route path="/warnings" element={<WarningsPage />} />
              <Route path="/leaves" element={<LeaveRequestsPage />} />
              <Route path="/schedule-changes" element={<ScheduleChangesPage />} />
              <Route path="/checkin" element={<SmartCheckinPage />} />

              {/* Dành cho Giảng viên & Phòng Đào tạo */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'TEACHER']} />}>
                <Route path="/attendance" element={<AttendancePage />} />
                <Route path="/students" element={<StudentListPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
              </Route>

              {/* Chỉ dành cho Phòng Đào tạo (Admin) */}
              <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                <Route path="/import" element={<ImportDataPage />} />
              </Route>
            </Route>
          </Route>

          {/* Chuyển hướng mặc định */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;
