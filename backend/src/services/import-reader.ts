import { appendFileSync, readFileSync, writeFileSync } from 'fs';
import { parentPort, workerData } from 'worker_threads';
import { openPromise, Entry } from 'yauzl';
import { SaxesParser } from 'saxes';
import { posix } from 'path';
import { CLASS_BATCH, ImportService, STUDENT_BATCH } from './import.service';
import { AppError } from '../middleware/errorHandler';

type Raw = Record<string, unknown>;

// Chỉ worker đọc Excel. Lưu từng lô hợp lệ vào file tạm, không đọc lại Excel khi xác nhận.
async function stage(path: string, legacy: boolean) {
  const service = new ImportService();
  const preview = service.parseRows('', '', [], []);
  const summary = preview.summary;
  const paths = [path + '.classes', path + '.students'];
  for (const file of paths) writeFileSync(file, '', { flag: 'wx', mode: 0o600 });

  function save(part: typeof preview) {
    for (const key of Object.keys(summary) as (keyof typeof summary)[]) {
      summary[key] += part.summary[key];
    }
    preview.errors.push(...part.errors.slice(0, 100 - preview.errors.length));
    preview.classes.push(...part.classes.slice(0, 20 - preview.classes.length));
    preview.students.push(...part.students.slice(0, 20 - preview.students.length));
    for (const [i, rows] of [part.classes, part.students].entries()) {
      const size = i === 0 ? CLASS_BATCH : STUDENT_BATCH;
      for (let start = 0; start < rows.length; start += size) {
        appendFileSync(paths[i], JSON.stringify(rows.slice(start, start + size)) + '\n');
      }
    }
    parentPort!.postMessage({ read: summary.totalClassRows + summary.totalStudentRows });
  }

  if (legacy) {
    const parsed = service.parseAndValidateWorkbook(readFileSync(path));
    preview.sheet1Name = parsed.sheet1Name;
    preview.sheet2Name = parsed.sheet2Name;
    save(parsed);
  } else {
    const zip = await openPromise(path, { autoClose: false });
    try {
      const entries = new Map<string, Entry>();
      for await (const entry of zip.eachEntry()) entries.set(entry.fileName, entry);

      // Chỉ giải nén từng phần cần đọc. Không tạo cây XML cho toàn bộ bảng.
      async function parse(file: string, setup: (parser: SaxesParser) => void) {
        const entry = entries.get(file);
        if (!entry) throw new Error('Missing worksheet');
        const parser = new SaxesParser();
        setup(parser);
        const input = await zip.openReadStreamPromise(entry);
        input.setEncoding('utf8');
        for await (const chunk of input) parser.write(chunk);
        parser.close();
      }

      const sheets: { name: string; ref: string }[] = [];
      const targets = new Map<string, string>();
      await parse('xl/workbook.xml', p => p.on('opentag', ({ name, attributes: a }) => {
        if (name === 'sheet') sheets.push({ name: a.name, ref: a['r:id'] });
      }));
      if (sheets.length < 2) throw new AppError('File Excel cần có hai sheet lớp học và sinh viên.', 400, 'INVALID_SHEET_COUNT');
      preview.sheet1Name = sheets[0].name;
      preview.sheet2Name = sheets[1].name;
      await parse('xl/_rels/workbook.xml.rels', p => p.on('opentag', ({ name, attributes: a }) => {
        if (name === 'Relationship') targets.set(a.Id, posix.resolve('/xl', a.Target).slice(1));
      }));

      const strings: string[] = [];
      if (entries.has('xl/sharedStrings.xml')) {
        await parse('xl/sharedStrings.xml', p => {
          let value = '', text = false;
          p.on('opentag', tag => {
            if (tag.name === 'si') value = '';
            if (tag.name === 't') text = true;
          });
          p.on('text', part => { if (text) value += part; });
          p.on('closetag', tag => {
            if (tag.name === 't') text = false;
            if (tag.name === 'si') strings.push(value);
          });
        });
      }
      for (const [i, sheet] of sheets.slice(0, 2).entries()) {
        const limit = i === 0 ? CLASS_BATCH : STUDENT_BATCH;
        let rows: Raw[] = [];
        function flush() {
          if (!rows.length) return;
          save(service.parseRows(preview.sheet1Name, preview.sheet2Name, i === 0 ? rows : [], i === 1 ? rows : []));
          rows = [];
        }
        await parse(targets.get(sheet.ref)!, p => {
          let headers: Raw | undefined;
          let row: Raw = Object.create(null);
          let rowNumber = 0, column = '', type = '', value = '', text = false;
          p.on('opentag', ({ name, attributes: a }) => {
            if (name === 'row') {
              rowNumber = Number(a.r) || rowNumber + 1;
              row = Object.create(null);
            } else if (name === 'c') {
              column = a.r?.replace(/\d+$/, '') ?? '';
              type = a.t;
              value = '';
            } else if (name === 'v' || name === 't') text = true;
          });
          p.on('text', part => { if (text) value += part; });
          p.on('closetag', ({ name }) => {
            if (name === 'v' || name === 't') text = false;
            if (name === 'c' && value !== '') {
              const key = headers ? headers[column] : column;
              if (typeof key === 'string') row[key] = type === 's' ? strings[Number(value)] : value;
            }
            if (name === 'row' && Object.keys(row).length) {
              if (!headers) headers = row;
              else {
                row.__rowNum__ = rowNumber - 1;
                rows.push(row);
                if (rows.length >= limit) flush();
              }
            }
          });
        });
        flush();
      }
    } finally {
      zip.close();
    }
  }
  return preview;
}

if (parentPort) {
  stage(workerData.path, workerData.legacy).then(
    preview => parentPort!.postMessage({ preview }),
    err => parentPort!.postMessage({ error: err instanceof AppError ? err.message : 'Không đọc được file Excel. Hãy kiểm tra định dạng file.' })
  );
}
