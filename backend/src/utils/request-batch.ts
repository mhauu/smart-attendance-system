import { AppError } from '../middleware/errorHandler';

// Cùng khóa chạy tuần tự, khác khóa vẫn chạy song song. Mỗi phần tử nhận đúng kết quả
// theo thứ tự đầu vào và chỉ sau khi hàm xử lý đã hoàn tất (kể cả COMMIT).
export function batchByKey<Input, Output>(
  waitMs: number,
  processBatch: (key: string, inputs: Input[]) => Promise<Array<Output | AppError>>
) {
  type Item = { input: Input; resolve: (value: Output) => void; reject: (reason: unknown) => void };
  const queues = new Map<string, Item[]>();
  const limit = 200;
  let pending = 0;

  async function drain(key: string, queue: Item[]) {
    while (queue.length) {
      const batch = queue.splice(0, limit);
      try {
        const results = await processBatch(key, batch.map(item => item.input));
        if (results.length !== batch.length) throw new Error('Thiếu kết quả xử lý lô.');
        results.forEach((result, index) => {
          if (result instanceof AppError) batch[index].reject(result);
          else batch[index].resolve(result);
        });
      } catch (err) {
        for (const item of batch) item.reject(err);
      } finally {
        pending -= batch.length;
      }
    }
    queues.delete(key);
  }

  return (key: string, input: Input) => new Promise<Output>((resolve, reject) => {
    let queue = queues.get(key);
    if (pending >= 2000 || (queue && queue.length >= 2 * limit)) {
      return reject(new AppError('Có nhiều yêu cầu cùng lúc. Vui lòng thử lại.', 503, 'CHECKIN_BUSY'));
    }
    if (!queue) {
      const created: Item[] = [];
      queues.set(key, created);
      setTimeout(() => void drain(key, created), waitMs);
      queue = created;
    }
    pending++;
    queue.push({ input, resolve, reject });
  });
}
