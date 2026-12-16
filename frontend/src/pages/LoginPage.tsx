import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { AlertCircle, Eye, EyeOff, GraduationCap, Loader2 } from 'lucide-react';

/**
 * Renders a crisp high-DPI halftone dot-matrix cat illustration
 * on a deep black canvas, matching the monochrome editorial aesthetic.
 */
const HalftoneArtCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      // Helper: distance from point (px, py) to triangle (a, b, c)
      const pointInTriangle = (
        px: number,
        py: number,
        ax: number,
        ay: number,
        bx: number,
        by: number,
        cx: number,
        cy: number
      ) => {
        const v0x = cx - ax;
        const v0y = cy - ay;
        const v1x = bx - ax;
        const v1y = by - ay;
        const v2x = px - ax;
        const v2y = py - ay;

        const dot00 = v0x * v0x + v0y * v0y;
        const dot01 = v0x * v1x + v0y * v1y;
        const dot02 = v0x * v2x + v0y * v2y;
        const dot11 = v1x * v1x + v1y * v1y;
        const dot12 = v1x * v2x + v1y * v2y;

        const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
        const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
        const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
        return u >= 0 && v >= 0 && u + v <= 1;
      };

      const spacing = 5.4;
      const cols = Math.ceil(w / spacing);
      const rows = Math.ceil(h / spacing);

      // Normalized coordinate space centered on the cat silhouette
      const cx = w * 0.54;
      const headCy = h * 0.52;
      const scale = Math.min(w, h) * 0.34;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = col * spacing + spacing * 0.5;
          const y = row * spacing + spacing * 0.5;

          const nx = (x - cx) / scale;
          const ny = (y - headCy) / scale;

          let intensity = 0;

          // Head (slightly wider oval)
          const headDist = Math.hypot(nx / 0.88, (ny + 0.04) / 0.78);
          if (headDist < 1.0) {
            const rim = Math.pow(1 - headDist, 0.55);
            intensity = Math.max(intensity, 0.25 + rim * 0.52);
          }

          // Left ear
          if (pointInTriangle(nx, ny, -0.78, -0.35, -0.72, -1.32, -0.18, -0.68)) {
            const earGrad = Math.max(0, 1 - Math.hypot(nx + 0.55, ny + 0.85) * 0.85);
            intensity = Math.max(intensity, 0.32 + earGrad * 0.55);
          }

          // Right ear
          if (pointInTriangle(nx, ny, 0.78, -0.35, 0.72, -1.32, 0.18, -0.68)) {
            const earGrad = Math.max(0, 1 - Math.hypot(nx - 0.55, ny + 0.85) * 0.85);
            intensity = Math.max(intensity, 0.32 + earGrad * 0.55);
          }

          // Shoulders / torso extending down to bottom edge
          const torsoDist = Math.hypot(nx / 1.08, (ny - 1.15) / 0.92);
          if (torsoDist < 1.0 && ny > 0.38) {
            const bodyGrad = Math.pow(1 - torsoDist, 0.6);
            intensity = Math.max(intensity, 0.2 + bodyGrad * 0.45);
          }

          // Subtle facial highlights (eyes + nose bridge + muzzle)
          const leftEye = Math.hypot((nx + 0.3) / 0.16, (ny + 0.1) / 0.11);
          const rightEye = Math.hypot((nx - 0.3) / 0.16, (ny + 0.1) / 0.11);
          if (leftEye < 1 || rightEye < 1) {
            intensity *= 0.28; // Darker eye sockets for contrast
          }

          const nose = Math.hypot(nx / 0.12, (ny - 0.14) / 0.08);
          if (nose < 1) {
            intensity = Math.max(intensity, 0.72 * (1 - nose * 0.4));
          }

          // Subtle whisker rays on the right and left
          for (const side of [-1, 1]) {
            for (const angleDeg of [-8, 0, 8]) {
              const rad = (angleDeg * Math.PI) / 180;
              const wx = nx - side * 0.45;
              const wy = ny - 0.16;
              const proj = wx * side * Math.cos(rad) + wy * Math.sin(rad);
              const perp = Math.abs(-wx * side * Math.sin(rad) + wy * Math.cos(rad));
              if (proj > 0 && proj < 0.95 && perp < 0.022) {
                intensity = Math.max(intensity, 0.55 * (1 - proj / 0.95));
              }
            }
          }

          // Soft ambient halftone scatter around silhouette
          const ambientNoise =
            Math.sin(col * 12.9898 + row * 78.233) * 43758.5453 -
            Math.floor(Math.sin(col * 12.9898 + row * 78.233) * 43758.5453);

          // Left-edge fade so it blends seamlessly with the frosted glass panel
          const leftFade = Math.min(1, Math.max(0, (x - w * 0.02) / (w * 0.22)));
          const bottomFade = Math.min(1, Math.max(0.15, 1 - Math.max(0, (y - h * 0.88) / (h * 0.14))));

          const finalVal = (intensity + (intensity > 0.05 ? ambientNoise * 0.12 : 0)) * leftFade * bottomFade;

          if (finalVal > 0.06) {
            const radius = Math.min(spacing * 0.42, 0.55 + finalVal * 1.45);
            const alpha = Math.min(0.88, finalVal * 0.78);
            ctx.fillStyle = `rgba(235, 235, 240, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block" aria-hidden="true" />;
};

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const { login, isLoading } = useAuthStore();
  const idleMinutes = localStorage.getItem('idleLogout');
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(email.trim(), password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'Đăng nhập không thành công. Vui lòng kiểm tra lại email và mật khẩu.'
      );
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#1b1c1f] flex items-center justify-center p-4 sm:p-8 select-none">
      {/* Monochrome Layered Misty Mountain Background */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #8e9094 0%, #6b6d72 28%, #47494e 58%, #232428 84%, #111214 100%)',
          }}
        />
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="mist1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9ca0a6" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#5c5e63" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="mist2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#65676d" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#3c3e43" stopOpacity="0.98" />
            </linearGradient>
            <linearGradient id="mist3" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#43454a" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#26272b" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="mist4" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2a2b2f" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#141518" stopOpacity="1" />
            </linearGradient>
          </defs>

          {/* Far misty ridge */}
          <path
            d="M0,250 L110,180 L230,220 L360,155 L500,210 L640,175 L790,235 L940,165 L1090,215 L1240,145 L1370,195 L1440,170 L1440,900 L0,900 Z"
            fill="url(#mist1)"
          />
          {/* Mid-far mountain layer */}
          <path
            d="M0,330 L90,280 L210,340 L330,260 L470,320 L610,275 L760,345 L910,265 L1060,335 L1210,250 L1350,310 L1440,285 L1440,900 L0,900 Z"
            fill="url(#mist2)"
          />
          {/* Mid mountain layer */}
          <path
            d="M0,455 L140,390 L280,445 L420,365 L580,450 L720,395 L870,460 L1020,380 L1180,455 L1320,385 L1440,430 L1440,900 L0,900 Z"
            fill="url(#mist3)"
          />
          {/* Near ridge */}
          <path
            d="M0,610 L130,545 L290,615 L450,555 L610,630 L780,565 L950,635 L1120,555 L1290,625 L1440,565 L1440,900 L0,900 Z"
            fill="url(#mist4)"
          />
          {/* Foreground dark silhouette */}
          <path
            d="M0,760 L180,715 L370,765 L560,720 L760,775 L960,725 L1160,770 L1330,725 L1440,750 L1440,900 L0,900 Z"
            fill="#0c0d0f"
          />
        </svg>

        {/* Subtle atmospheric vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, transparent 35%, rgba(0, 0, 0, 0.45) 100%)',
          }}
        />
      </div>

      {/* Centered Frosted-Glass + Halftone Split Card */}
      <div className="relative z-10 w-full max-w-[920px] min-h-[540px] rounded-[22px] border border-white/15 shadow-[0_32px_90px_rgba(0,0,0,0.72)] overflow-hidden grid grid-cols-1 md:grid-cols-12 backdrop-blur-2xl bg-gradient-to-r from-white/[0.14] via-zinc-900/65 to-[#060606]">
        {/* Left Panel: Minimalist Frosted Login Form */}
        <div className="md:col-span-6 p-8 sm:p-11 flex flex-col justify-between bg-gradient-to-r from-white/[0.06] via-zinc-900/35 to-transparent">
          {/* Top Brand */}
          <div className="flex items-center gap-2.5 text-white/90">
            <div className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
              <GraduationCap className="w-4 h-4 text-white" />
            </div>
            <span className="text-xs font-semibold tracking-wide text-white/90">
              EduIntelligence
            </span>
          </div>

          {/* Form Block */}
          <div className="my-auto py-8">
            <div className="mb-7">
              <h1 className="text-[28px] sm:text-[32px] font-semibold text-white tracking-tight leading-tight">
                Đăng nhập
              </h1>
              <p className="text-xs text-zinc-300/80 mt-1.5">
                Tiếp tục để truy cập Cổng Đào tạo &amp; Điểm danh
              </p>
            </div>

            {!error && idleMinutes && (
              <p role="status" className="mb-5 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-300/30 text-amber-100 text-xs leading-relaxed">
                Bạn đã được đăng xuất sau {idleMinutes} phút không hoạt động. Vui lòng đăng nhập lại.
              </p>
            )}

            {error && (
              <div className="mb-5 px-4 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-[11px] font-medium text-zinc-200/90 ml-3 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Nhập email của bạn"
                  className="w-full px-5 py-3 rounded-full bg-white/[0.08] border border-white/20 text-sm text-white placeholder:text-zinc-300/50 focus:outline-none focus:bg-white/[0.13] focus:border-white/45 transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[11px] font-medium text-zinc-200/90 ml-3 mb-1.5"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu của bạn"
                    className="w-full pl-5 pr-12 py-3 rounded-full bg-white/[0.08] border border-white/20 text-sm text-white placeholder:text-zinc-300/50 focus:outline-none focus:bg-white/[0.13] focus:border-white/45 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-300/70 hover:text-white transition-colors p-1"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-3 py-3.5 rounded-full bg-[#060606] hover:bg-zinc-900 active:scale-[0.99] disabled:opacity-50 text-white text-sm font-medium border border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.45)] transition-all flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang xác thực...</span>
                  </>
                ) : (
                  <span>Đăng nhập</span>
                )}
              </button>
            </form>
          </div>

          {/* Bottom Security Caption */}
          <div className="text-[11px] text-zinc-300/55">
            © 2026 EduIntelligence • Hệ thống xác thực bảo mật
          </div>
        </div>

        {/* Right Panel: Seamless Black & Halftone Dot-Matrix Art */}
        <div className="hidden md:block md:col-span-6 relative bg-[#060606]">
          <HalftoneArtCanvas />
        </div>
      </div>
    </div>
  );
};
