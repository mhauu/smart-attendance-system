import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import { Bell, LogOut, Menu, ChevronRight, AlertTriangle, Calendar, User as UserIcon, ChevronDown } from 'lucide-react';
import api from '../api/client';
import { EarlyWarning, Semester } from '../types';
import { Link, useLocation } from 'react-router-dom';

interface NavbarProps {
  onOpenMobileSidebar: () => void;
}

const ROUTE_META: Record<string, { title: string; breadcrumb: string }> = {
  '/dashboard': { title: 'Tổng quan Học vụ', breadcrumb: 'Bảng điều khiển' },
  '/attendance': { title: 'Quản lý Điểm danh', breadcrumb: 'Điểm danh sinh viên' },
  '/checkin': { title: 'Điểm danh Thông minh QR / OTP', breadcrumb: 'Điểm danh QR / OTP' },
  '/leaves': { title: 'Đơn Xin Nghỉ Học Có Phép', breadcrumb: 'Đơn xin nghỉ học' },
  '/schedule-changes': { title: 'Quản lý Thay đổi Lịch dạy & Dạy bù', breadcrumb: 'Đổi lịch / Dạy bù' },
  '/import': { title: 'Import Dữ liệu Đào tạo (Excel 2 Sheet)', breadcrumb: 'Import Excel' },
  '/warnings': { title: 'Trung tâm Cảnh báo Sớm', breadcrumb: 'Cảnh báo học vụ' },
  '/analytics': { title: 'Phân tích Dữ liệu Học vụ', breadcrumb: 'Phân tích & Xu thế' },
  '/reports': { title: 'Trung tâm Xuất Báo cáo', breadcrumb: 'Báo cáo & Xuất file' },
  '/students': { title: 'Danh bạ Sinh viên', breadcrumb: 'Sinh viên' },
  '/classes': { title: 'Quản lý Lớp học phần', breadcrumb: 'Lớp học phần' },
};

export const Navbar: React.FC<NavbarProps> = ({ onOpenMobileSidebar }) => {
  const { user, logout } = useAuthStore();
  const location = useLocation();
  const [warnings, setWarnings] = useState<EarlyWarning[]>([]);
  const [currentSemester, setCurrentSemester] = useState<Semester | null>(null);
  const [showWarningMenu, setShowWarningMenu] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchHeaderData = async () => {
      try {
        const [warnRes, semRes] = await Promise.all([
          api.get('/warnings?isResolved=false'),
          api.get('/academic/semesters'),
        ]);
        setWarnings(warnRes.data.data || []);
        const sems: Semester[] = semRes.data.data || [];
        setCurrentSemester(sems.find((s) => s.isCurrent) || sems[0] || null);
      } catch {
        // Ignored quietly
      }
    };

    fetchHeaderData();
    const interval = setInterval(fetchHeaderData, 45000);
    window.addEventListener('warnings-changed', fetchHeaderData);
    return () => {
      clearInterval(interval);
      window.removeEventListener('warnings-changed', fetchHeaderData);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowWarningMenu(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setShowAccountMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const meta = ROUTE_META[location.pathname] || { title: 'EduIntelligence', breadcrumb: 'Trang' };

  const getRoleName = (r?: string) => {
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
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between sticky top-0 z-20">
      {/* Left: Mobile toggle + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-2 text-[#24305E] hover:bg-slate-100 rounded-lg"
          aria-label="Mở menu điều hướng"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Link to="/dashboard" className="hover:text-[#374785] transition-colors">
              Cổng Đào tạo
            </Link>
            <ChevronRight className="w-3 h-3 shrink-0" />
            <span className="text-[#374785] font-semibold truncate">{meta.breadcrumb}</span>
          </div>
          <h2 className="text-sm sm:text-base font-bold text-[#24305E] leading-tight truncate">
            {meta.title}
          </h2>
        </div>
      </div>

      {/* Right: Semester badge + Notifications + Account */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        {currentSemester && (
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-[#F8E9A1]/45 border border-[#F8E9A1] text-[#24305E] rounded-lg text-xs font-semibold">
            <Calendar className="w-3.5 h-3.5 text-[#374785]" />
            <span>{currentSemester.name}</span>
          </div>
        )}

        {/* Notification / Warning Center */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowWarningMenu((v) => !v)}
            className="p-2 text-slate-500 hover:text-[#24305E] hover:bg-slate-100 rounded-lg transition-colors relative"
            title="Thông báo & Cảnh báo học vụ"
          >
            <Bell className="w-5 h-5" />
            {warnings.length > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-[#F76C6C] text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {warnings.length > 9 ? '9+' : warnings.length}
              </span>
            )}
          </button>

          {showWarningMenu && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50">
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#24305E] uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F76C6C]" />
                  Cảnh báo học vụ ({warnings.length})
                </h4>
                <Link
                  to="/warnings"
                  onClick={() => setShowWarningMenu(false)}
                  className="text-xs text-[#374785] font-semibold hover:underline"
                >
                  Trung tâm cảnh báo
                </Link>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {warnings.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    Không có cảnh báo học vụ nào chưa xử lý
                  </p>
                ) : (
                  warnings.slice(0, 6).map((w) => (
                    <Link
                      key={w.id}
                      to="/warnings"
                      onClick={() => setShowWarningMenu(false)}
                      className="block p-3 hover:bg-slate-50 text-xs transition-colors"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-[#24305E]">
                          {w.student.fullName} ({w.student.studentCode})
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            w.warningLevel === 'RED'
                              ? 'bg-[#F76C6C]/15 text-[#F76C6C]'
                              : 'bg-[#F8E9A1]/70 text-[#24305E]'
                          }`}
                        >
                          {w.warningLevel === 'RED' ? 'CẤM THI' : 'CẢNH BÁO'}
                        </span>
                      </div>
                      <p className="text-slate-600 text-[11px] leading-relaxed line-clamp-2 mb-1">
                        {w.reason}
                      </p>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {w.classSection.sectionCode} • Tuần {w.weekNumber}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-6 w-px bg-slate-200 hidden sm:block" />

        {/* Account Dropdown */}
        <div className="relative" ref={accountRef}>
          <button
            type="button"
            onClick={() => setShowAccountMenu((v) => !v)}
            className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-[#24305E] text-[#F8E9A1] flex items-center justify-center font-bold text-xs">
              {user?.fullName?.charAt(0) || 'U'}
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-bold text-[#24305E] leading-none">{user?.fullName || 'Người dùng'}</p>
              <p className="text-[10px] text-slate-500 font-medium mt-0.5">{getRoleName(user?.role)}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
          </button>

          {showAccountMenu && (
            <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-xs">
              <div className="px-3.5 py-2 border-b border-slate-100">
                <p className="font-bold text-[#24305E] truncate">{user?.fullName}</p>
                <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
              </div>
              <div className="px-3.5 py-2 flex items-center gap-2 text-slate-600">
                <UserIcon className="w-3.5 h-3.5 text-[#374785]" />
                <span>Vai trò: <strong>{getRoleName(user?.role)}</strong></span>
              </div>
              <div className="border-t border-slate-100 mt-1 pt-1">
                <button
                  type="button"
                  onClick={() => logout()}
                  className="w-full px-3.5 py-2 text-left text-[#F76C6C] font-semibold hover:bg-rose-50 flex items-center gap-2 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất khỏi hệ thống</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
