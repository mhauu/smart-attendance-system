import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import {
  LayoutDashboard,
  CheckSquare,
  AlertTriangle,
  BarChart3,
  FileSpreadsheet,
  BookOpen,
  GraduationCap,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
  QrCode,
  FileText,
  CalendarClock,
  Upload,
} from 'lucide-react';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { user, logout } = useAuthStore();
  const role = user?.role;

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
      isActive
        ? 'bg-[#374785] text-white shadow-sm border-l-4 border-[#F8E9A1]'
        : 'text-slate-300 hover:bg-white/10 hover:text-white border-l-4 border-transparent'
    } ${collapsed ? 'justify-center px-2' : ''}`;

  const getRoleBadge = (r?: string) => {
    switch (r) {
      case 'ADMIN':
        return 'Phòng Đào tạo';
      case 'TEACHER':
        return 'Giảng viên';
      case 'STUDENT':
        return 'Sinh viên';
      default:
        return r || '';
    }
  };

  return (
    <aside
      className={`fixed left-0 top-0 h-screen bg-academic-navy text-white flex flex-col z-40 transition-all duration-200 border-r border-[#1b2449] ${
        collapsed ? 'lg:w-20' : 'lg:w-64'
      } ${mobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}`}
    >
      {/* Logo & System Title */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-9 h-9 rounded-lg bg-[#A8D0E6] text-[#24305E] flex items-center justify-center font-bold shrink-0 shadow-sm">
            <GraduationCap className="w-5 h-5" />
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <h1 className="font-bold text-white text-sm tracking-tight leading-none truncate">
                EduIntelligence
              </h1>
              <span className="text-[10px] text-[#A8D0E6] font-medium block mt-1 truncate">
                Academic Portal
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1 text-slate-300 hover:text-white rounded-md"
          aria-label="Đóng menu"
        >
          <X className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:flex p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-md transition-colors"
          title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          {!collapsed && (
            <p className="px-3 text-[10px] font-semibold text-[#A8D0E6]/70 uppercase tracking-widest mb-2">
              Học vụ & Điểm danh
            </p>
          )}
          <nav className="space-y-1">
            <NavLink to="/dashboard" onClick={onCloseMobile} className={navItemClass} title="Bảng điều khiển">
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Bảng điều khiển</span>}
            </NavLink>

            {(role === 'TEACHER' || role === 'ADMIN') && (
              <NavLink to="/attendance" onClick={onCloseMobile} className={navItemClass} title="Điểm danh sinh viên">
                <CheckSquare className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Điểm danh</span>}
              </NavLink>
            )}

            <NavLink to="/checkin" onClick={onCloseMobile} className={navItemClass} title="Điểm danh QR / OTP">
              <QrCode className="w-4 h-4 shrink-0 text-[#A8D0E6]" />
              {!collapsed && <span>{role === 'STUDENT' ? 'Điểm danh QR / OTP' : 'Chiếu QR / OTP'}</span>}
            </NavLink>

            <NavLink to="/leaves" onClick={onCloseMobile} className={navItemClass} title="Đơn xin nghỉ học">
              <FileText className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Đơn xin nghỉ học</span>}
            </NavLink>

            <NavLink to="/schedule-changes" onClick={onCloseMobile} className={navItemClass} title="Thay đổi lịch dạy">
              <CalendarClock className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Đổi lịch / Dạy bù</span>}
            </NavLink>

            <NavLink to="/warnings" onClick={onCloseMobile} className={navItemClass} title="Cảnh báo học vụ">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#F8E9A1]" />
              {!collapsed && <span>Cảnh báo học vụ</span>}
            </NavLink>

            <NavLink to="/classes" onClick={onCloseMobile} className={navItemClass} title="Lớp học phần">
              <BookOpen className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Lớp học phần</span>}
            </NavLink>

            {(role === 'TEACHER' || role === 'ADMIN') && (
              <NavLink to="/students" onClick={onCloseMobile} className={navItemClass} title="Sinh viên">
                <GraduationCap className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Sinh viên</span>}
              </NavLink>
            )}
          </nav>
        </div>

        {(role === 'ADMIN' || role === 'TEACHER') && (
          <div>
            {!collapsed && (
              <p className="px-3 text-[10px] font-semibold text-[#A8D0E6]/70 uppercase tracking-widest mb-2">
                Phân tích & Báo cáo
              </p>
            )}
            <nav className="space-y-1">
              <NavLink to="/analytics" onClick={onCloseMobile} className={navItemClass} title="Phân tích học vụ">
                <BarChart3 className="w-4 h-4 shrink-0 text-[#A8D0E6]" />
                {!collapsed && <span>Phân tích học vụ</span>}
              </NavLink>
              <NavLink to="/reports" onClick={onCloseMobile} className={navItemClass} title="Xuất báo cáo">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Báo cáo & Xuất file</span>}
              </NavLink>
              {role === 'ADMIN' && (
                <NavLink to="/import" onClick={onCloseMobile} className={navItemClass} title="Import Excel 2 Sheet">
                  <Upload className="w-4 h-4 shrink-0 text-[#F8E9A1]" />
                  {!collapsed && <span>Import Excel (2 Sheet)</span>}
                </NavLink>
              )}
            </nav>
          </div>
        )}
      </div>

      {/* User Footer */}
      <div className="p-3 border-t border-white/10 bg-[#1c264d]">
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between gap-2'}`}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-9 h-9 rounded-lg bg-[#374785] border border-[#A8D0E6]/30 flex items-center justify-center text-[#F8E9A1] font-bold text-xs shrink-0">
              {user?.fullName?.charAt(0) || 'U'}
            </div>
            {!collapsed && (
              <div className="overflow-hidden">
                <p className="text-xs font-semibold text-white truncate">{user?.fullName || 'Người dùng'}</p>
                <span className="inline-block text-[10px] text-[#A8D0E6] font-medium">
                  {getRoleBadge(role)}
                </span>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={() => logout()}
              title="Đăng xuất"
              className="p-1.5 text-slate-300 hover:text-[#F76C6C] hover:bg-white/10 rounded-lg transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
