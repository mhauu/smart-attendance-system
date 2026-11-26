import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { GraduationCap, Lock, Mail, AlertCircle, ArrowRight, ShieldCheck, BarChart3, CheckCircle2 } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login, isLoading } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại tài khoản.');
    }
  };

  const handleFillAccount = (testEmail: string, testPass: string) => {
    setEmail(testEmail);
    setPassword(testPass);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col lg:flex-row">
      {/* Left Institutional Brand Panel */}
      <div className="lg:w-5/12 bg-[#24305E] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-xl bg-[#A8D0E6] text-[#24305E] flex items-center justify-center font-bold shadow-sm">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-none">EduIntelligence</h1>
              <span className="text-[11px] text-[#A8D0E6] font-medium block mt-1">
                University Academic Intelligence System
              </span>
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight mb-4">
            Quản lý Điểm danh &amp; <span className="text-[#F8E9A1]">Cảnh báo Học vụ Thông minh</span>
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed max-w-md">
            Nền tảng chuyên biệt hỗ trợ Giảng viên điểm danh nhanh theo tuần học, tự động phát hiện sinh viên vắng vượt ngưỡng và phân tích xu thế chuyên cần toàn trường.
          </p>

          <div className="mt-8 space-y-3.5 text-xs text-slate-200">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-4 h-4 text-[#A8D0E6] shrink-0" />
              <span>Điểm danh lớp học phần &amp; Ma trận 15 tuần trực quan</span>
            </div>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-[#F8E9A1] shrink-0" />
              <span>Cảnh báo sớm tự động theo ngưỡng chuyên cần từng tuần</span>
            </div>
            <div className="flex items-center gap-3">
              <BarChart3 className="w-4 h-4 text-[#F76C6C] shrink-0" />
              <span>Phân tích môn học &amp; lớp học có vấn đề chuyên cần</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-8 mt-8 border-t border-white/10 text-[11px] text-slate-400">
          © 2024 - 2025 University Academic Portal • Powered by React, Express &amp; Supabase
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-7 sm:p-8">
          <div className="mb-6">
            <h3 className="text-xl font-bold text-[#24305E]">Đăng nhập Cổng Đào tạo</h3>
            <p className="text-xs text-slate-500 mt-1">
              Sử dụng tài khoản Giảng viên, Sinh viên hoặc Phòng Đào tạo
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-[#F76C6C]/40 rounded-lg flex items-start gap-2.5 text-[#DC2626] text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-[#24305E] uppercase tracking-wider mb-1.5">
                Email đăng nhập
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu.vn"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-[#24305E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20 focus:border-[#374785] transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#24305E] uppercase tracking-wider mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-[#24305E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#374785]/20 focus:border-[#374785] transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 bg-[#374785] hover:bg-[#24305E] disabled:opacity-50 text-white font-bold rounded-lg text-sm transition-colors flex items-center justify-center gap-2 mt-2"
            >
              {isLoading ? 'Đang xác thực...' : 'Đăng nhập vào Hệ thống'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* 1-Click Test Accounts */}
          <div className="mt-7 pt-5 border-t border-slate-100">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 text-center">
              Tài khoản kiểm thử nhanh (1-Click)
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => handleFillAccount('admin@school.edu.vn', 'Admin@123')}
                className="w-full px-3 py-2 text-left bg-slate-50 hover:bg-[#A8D0E6]/20 border border-slate-200 rounded-lg text-xs transition-colors flex items-center justify-between"
              >
                <div>
                  <span className="font-bold text-[#24305E]">Phòng Đào tạo (Admin)</span>
                  <span className="text-[10px] text-slate-500 block">admin@school.edu.vn</span>
                </div>
                <span className="px-2 py-0.5 bg-[#24305E] text-[#F8E9A1] font-bold text-[9px] rounded">ADMIN</span>
              </button>

              <button
                type="button"
                onClick={() => handleFillAccount('gv.hung@school.edu.vn', 'Teacher@123')}
                className="w-full px-3 py-2 text-left bg-slate-50 hover:bg-[#A8D0E6]/20 border border-slate-200 rounded-lg text-xs transition-colors flex items-center justify-between"
              >
                <div>
                  <span className="font-bold text-[#24305E]">TS. Nguyễn Văn Hùng (GV Web)</span>
                  <span className="text-[10px] text-slate-500 block">gv.hung@school.edu.vn</span>
                </div>
                <span className="px-2 py-0.5 bg-[#374785] text-white font-bold text-[9px] rounded">GIẢNG VIÊN</span>
              </button>

              <button
                type="button"
                onClick={() => handleFillAccount('sv.cuong@school.edu.vn', 'Student@123')}
                className="w-full px-3 py-2 text-left bg-slate-50 hover:bg-[#F8E9A1]/30 border border-slate-200 rounded-lg text-xs transition-colors flex items-center justify-between"
              >
                <div>
                  <span className="font-bold text-[#24305E]">SV. Lê Văn Cường (Nguy cơ cao)</span>
                  <span className="text-[10px] text-slate-500 block">sv.cuong@school.edu.vn</span>
                </div>
                <span className="px-2 py-0.5 bg-[#F8E9A1] text-[#24305E] font-bold text-[9px] rounded">CẢNH BÁO</span>
              </button>

              <button
                type="button"
                onClick={() => handleFillAccount('sv.dung@school.edu.vn', 'Student@123')}
                className="w-full px-3 py-2 text-left bg-slate-50 hover:bg-[#F76C6C]/15 border border-slate-200 rounded-lg text-xs transition-colors flex items-center justify-between"
              >
                <div>
                  <span className="font-bold text-[#24305E]">SV. Phạm Quốc Dũng (Cấm thi)</span>
                  <span className="text-[10px] text-slate-500 block">sv.dung@school.edu.vn</span>
                </div>
                <span className="px-2 py-0.5 bg-[#F76C6C] text-white font-bold text-[9px] rounded">CẤM THI</span>
              </button>

              <button
                type="button"
                onClick={() => handleFillAccount('sv.an@school.edu.vn', 'Student@123')}
                className="w-full px-3 py-2 text-left bg-slate-50 hover:bg-emerald-50 border border-slate-200 rounded-lg text-xs transition-colors flex items-center justify-between"
              >
                <div>
                  <span className="font-bold text-[#24305E]">SV. Nguyễn Hoàng An (Đi học đều)</span>
                  <span className="text-[10px] text-slate-500 block">sv.an@school.edu.vn</span>
                </div>
                <span className="px-2 py-0.5 bg-emerald-100 text-[#15803D] font-bold text-[9px] rounded">SINH VIÊN</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
