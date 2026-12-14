import { csvPart, exportFile } from './exportMatches.ts';
import type { Observation } from '../../api/types.ts';

const items: Observation[] = [];
const chunks: Blob[] = [];
let count = 0;
let size = 0;

function encode(rows: Observation[], format: 'csv' | 'xlsx', last: boolean) {
  if (format === 'csv') {
    const chunk = csvPart(rows, !chunks.length);
    size += chunk.size;
    if (size > 64 * 1024 * 1024) throw Error('Сузьте фильтр. Лимит CSV — 64 МБ.');
    chunks.push(chunk);
    return last ? new Blob(chunks, { type: chunk.type }) : null;
  }
  size += JSON.stringify(rows).length;
  if (count > 5000 || size > 16_000_000) throw Error('Лимит Excel — 5000 строк и 16 млн символов. Используйте CSV.');
  items.push(...rows);
  return last ? exportFile(items, format) : null;
}

self.onmessage = ({ data }: MessageEvent<{ rows: Observation[]; format: 'csv' | 'xlsx'; last: boolean }>) => {
  try {
    if (!count && !data.rows.length) throw Error('Нет записей для экспорта.');
    if (data.rows.some(row => !row.review)) throw Error('Для экспорта обновите сервер.');
    count += data.rows.length;
    self.postMessage({ count, file: encode(data.rows, data.format, data.last) });
  } catch (cause) {
    self.postMessage({ error: (cause as Error).message });
  }
};
