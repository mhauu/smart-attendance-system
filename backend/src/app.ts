import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import rateLimit from 'express-rate-limit';
import routes from './routes';
import { errorHandler } from './middleware/errorHandler';
import { rateLimitKey } from './middleware/authenticate';

const app = express();
app.set('trust proxy', true);
const PORT = process.env.PORT || 5000;

// Security & Parsing Middleware
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow server-to-server, curl, and health checks with no Origin header
      if (!origin) return callback(null, true);
      const normalizedOrigin = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes('*') || allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static serving for uploaded proof images
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Global rate limiting (tắt hoặc nới lỏng trong môi trường development để không bị nghẽn)
const globalLimiter = rateLimit({
  keyGenerator: rateLimitKey,
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10), // 1 phút
  max: parseInt(process.env.RATE_LIMIT_MAX || '2000', 10), // Tăng lên 2000 requests/phút
  skip: () => process.env.NODE_ENV === 'development', // Bỏ qua rate limit khi đang dev
  message: {
    success: false,
    error: 'TOO_MANY_REQUESTS',
    message: 'Bạn đang gửi quá nhiều yêu cầu cùng lúc. Vui lòng thử lại sau giây lát.',
  },
});
app.use('/api', globalLimiter);

// Auth endpoints specific rate limit (nới lỏng cho môi trường học tập/thử nghiệm)
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '100', 10), // 100 lần/phút
  skip: () => process.env.NODE_ENV === 'development',
  message: {
    success: false,
    error: 'TOO_MANY_REQUESTS',
    message: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 1 phút.',
  },
});
app.use('/api/auth/login', authLimiter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    service: 'Attendance & Analytics API',
  });
});

// Main API routes
app.use('/api', routes);

// Centralized error handler
app.use(errorHandler);

// Start server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`🚀 Attendance Backend running on port ${PORT}`);
    console.log(`🔗 API Base: http://localhost:${PORT}/api`);
    console.log(`🩺 Health: http://localhost:${PORT}/health`);
  });
}

export default app;
