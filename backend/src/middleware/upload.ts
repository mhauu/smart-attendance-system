import multer from 'multer';
import path from 'path';
import { tmpdir } from 'os';
import fs from 'fs';
import { AppError } from './errorHandler';

const leaveProofDir = path.resolve(__dirname, '../../uploads/leave-proofs');
if (!fs.existsSync(leaveProofDir)) {
  fs.mkdirSync(leaveProofDir, { recursive: true });
}

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, leaveProofDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const uniqueName = `proof-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, uniqueName);
  },
});

export const uploadProofImage = multer({
  storage: imageStorage,
  limits: {
    fileSize: 3 * 1024 * 1024, // Tối đa 3MB để không làm chậm hệ thống
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError('Chỉ chấp nhận ảnh minh chứng định dạng JPG, PNG hoặc WEBP.', 400, 'INVALID_FILE_TYPE'));
    }
  },
});

const importDir = path.join(tmpdir(), 'smart-attendance-imports');
fs.mkdirSync(importDir, { recursive: true, mode: 0o700 });

export const uploadExcelFile = multer({
  // File Excel không nằm trong thư mục /uploads được phục vụ công khai.
  dest: importDir,
  limits: {
    fileSize: 50 * 1024 * 1024, // .xls cũ vẫn giới hạn 5 MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.xlsx' || ext === '.xls') {
      cb(null, true);
    } else {
      cb(new AppError('Chỉ chấp nhận file Excel định dạng .xlsx hoặc .xls.', 400, 'INVALID_EXCEL_FILE'));
    }
  },
});
