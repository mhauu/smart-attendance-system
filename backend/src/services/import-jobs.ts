import { randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { unlink } from 'fs/promises';
import { extname, join } from 'path';
import { createInterface } from 'readline';
import { Worker } from 'worker_threads';
import { AppError } from '../middleware/errorHandler';
import { ImportService, ImportStats, ParsedClassRow, ParsedStudentRow, Preview } from './import.service';

type Status = 'queued' | 'reading' | 'ready' | 'running' | 'cancelling' | 'cancelled' | 'completed' | 'failed';
interface Job {
  id: string;
  fileName: string;
  status: Status;
  phase: 'preview' | 'classes' | 'students';
  processed: number;
  total: number;
  batches: number;
  preview?: Preview;
  stats?: ImportStats;
  semester?: { id: string; name: string };
  error?: string;
}
interface Entry {
  path: string;
  job: Job;
  expiry?: NodeJS.Timeout;
}

// Một tiến trình backend, một hàng đợi. Không để các lô tranh kết nối hoặc phân lớp đồng thời.
const latest = new Map<string, Entry>();
const service = new ImportService();
const retention = 60 * 60 * 1000;
let queue = Promise.resolve();

function cleanup(path: string) {
  for (const name of [path, path + '.classes', path + '.students']) {
    void unlink(name).catch(err => {
      if (err.code !== 'ENOENT') console.error('Không dọn được file import tạm', err.code);
    });
  }
}

function expire(owner: string, entry: Entry) {
  entry.expiry = setTimeout(() => {
    if (latest.get(owner) === entry) {
      latest.delete(owner);
      cleanup(entry.path);
    }
  }, retention);
  entry.expiry.unref();
}

async function* readBatches<T>(path: string): AsyncGenerator<T[]> {
  const input = createReadStream(path, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) yield JSON.parse(line) as T[];
  } finally {
    lines.close();
    input.destroy();
  }
}

function readWorkbook(entry: Entry, legacy: boolean): Promise<Preview> {
  const { job, path } = entry;
  return new Promise((resolve, reject) => {
    const file = join(__dirname, 'import-reader' + extname(__filename));
    const worker = new Worker(file, {
      workerData: { path, legacy },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
      execArgv: file.endsWith('.ts') ? ['-r', require.resolve('ts-node/register/transpile-only')] : [],
    });
    const timeout = setTimeout(() => {
      reject(new AppError('Đọc file quá lâu. Vui lòng chia nhỏ file.', 408, 'READ_TIMEOUT'));
      void worker.terminate();
    }, 10 * 60 * 1000);
    worker.on('message', (msg: { read?: number; preview?: Preview; error?: string }) => {
      if (msg.read !== undefined) job.processed = msg.read;
      if (msg.preview) resolve(msg.preview);
      if (msg.error) reject(new AppError(msg.error, 400, 'INVALID_WORKBOOK'));
    });
    worker.once('error', err => {
      reject((err as NodeJS.ErrnoException).code === 'ERR_WORKER_OUT_OF_MEMORY'
        ? new AppError('File cần quá nhiều bộ nhớ. Vui lòng tách thành các file nhỏ hơn.', 413, 'WORKBOOK_TOO_LARGE')
        : err);
    });
    worker.once('exit', () => {
      clearTimeout(timeout);
      reject(new Error('Excel reader exited without a result'));
    });
  });
}

function schedule(owner: string, entry: Entry, task: () => Promise<void>) {
  const { job, path } = entry;
  queue = queue.then(async () => {
    try {
      if (job.status !== 'cancelling') await task();
      if (job.status === 'cancelling') job.status = 'cancelled';
    } catch (err) {
      job.status = 'failed';
      job.error = err instanceof AppError ? err.message : job.phase === 'preview'
        ? 'Không thể đọc file Excel. Vui lòng kiểm tra file và thử lại.'
        : 'Không thể lưu lô tiếp theo. Các lô đã hoàn tất vẫn được giữ. Hãy kiểm tra dữ liệu và kết nối trước khi nhập lại.';
      console.error('Import', job.id, job.phase, err instanceof Error ? err.name : 'Error', (err as any)?.code);
    } finally {
      if (job.status !== 'ready') cleanup(path);
      expire(owner, entry);
    }
  });
}

export function currentImport(owner: string) {
  return latest.get(owner)?.job ?? null;
}

function getEntry(owner: string, id: string) {
  const entry = latest.get(owner);
  if (!entry || entry.job.id !== id) {
    throw new AppError('Phiên import không còn tồn tại. Hãy chọn lại file.', 404, 'IMPORT_NOT_FOUND');
  }
  return entry;
}

export function prepareImport(owner: string, file: Express.Multer.File) {
  const legacy = file.originalname.toLowerCase().endsWith('.xls');
  if (legacy && file.size > 5 * 1024 * 1024) {
    cleanup(file.path);
    throw new AppError('File .xls tối đa 5 MB. Hãy lưu thành .xlsx để nhập file lớn.', 413, 'XLS_LIMIT');
  }
  const previous = latest.get(owner);
  if (previous) {
    if (['queued', 'reading', 'running', 'cancelling'].includes(previous.job.status)) {
      cleanup(file.path);
      throw new AppError('Bạn đang có một tác vụ import.', 409, 'IMPORT_BUSY');
    }
    clearTimeout(previous.expiry);
    cleanup(previous.path);
  }
  const decoded = Buffer.from(file.originalname, 'latin1').toString('utf8');
  const job: Job = {
    id: randomUUID(), fileName: decoded.includes('\uFFFD') ? file.originalname : decoded, phase: 'preview',
    processed: 0, total: 0, batches: 0, status: 'queued',
  };
  const entry = { job, path: file.path };
  latest.set(owner, entry);
  schedule(owner, entry, async () => {
    job.status = 'reading';
    const preview = await readWorkbook(entry, legacy);
    await unlink(entry.path);
    job.preview = preview;
    job.total = preview.summary.totalClassRows + preview.summary.totalStudentRows;
    job.processed = 0;
    job.status = 'ready';
  });
  return job;
}

export function executeImport(owner: string, id: string, semesterId?: string) {
  const entry = getEntry(owner, id);
  const { job, path } = entry;
  if (job.status !== 'ready' || !job.preview) {
    throw new AppError('Tác vụ chưa sẵn sàng hoặc đã được xác nhận.', 409, 'IMPORT_NOT_READY');
  }
  const { validClasses, validStudents, errorCount } = job.preview.summary;
  if (!validClasses && !validStudents) {
    throw new AppError('Không có dữ liệu hợp lệ để import.', 400, 'EMPTY_IMPORT');
  }
  clearTimeout(entry.expiry);
  // Sau xác nhận chỉ cần số liệu, không gửi lại bảng xem trước ở mỗi lần lấy tiến độ.
  job.preview.classes = [];
  job.preview.students = [];
  job.phase = validClasses ? 'classes' : 'students';
  job.status = 'queued';
  job.processed = errorCount; // Các dòng lỗi đã được xử lý khi xem trước.
  schedule(owner, entry, async () => {
    job.status = 'running';
    const cancelled = () => job.status === 'cancelling';
    const result = await service.importBatches({
      classes: readBatches<ParsedClassRow>(path + '.classes'),
      students: readBatches<ParsedStudentRow>(path + '.students'),
    }, semesterId, (phase, count, stats) => {
      job.phase = phase;
      job.batches++;
      job.processed += count;
      job.stats = stats;
    }, cancelled);
    job.semester = result.semester;
    if (job.processed === job.total) job.status = 'completed';
    else if (!cancelled()) throw new Error('Incomplete import');
  });
  return job;
}

export function cancelImport(owner: string, id: string) {
  const { job } = getEntry(owner, id);
  if (job.phase !== 'preview' && (job.status === 'running' || job.status === 'queued')) {
    job.status = 'cancelling';
  }
  return job;
}
