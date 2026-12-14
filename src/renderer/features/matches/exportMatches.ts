import { strToU8, zipSync } from 'fflate';
import type { Observation } from '../../api/types.ts';
import { statusLabel } from './review.ts';

const header = ['ID','Когда','Сессии','Источник','Автор','Текст','Приоритет','Статус','Метка','Заметка','Избранное','Ссылка','Причины'];
function cells(row: Observation) {
  const review = row.review?.entry;
  return [row.id, row.sentAt, row.review?.accounts || row.account, row.chatTitle, row.sender, row.text, String(row.priority),
    statusLabel(review?.status || 'new'), review?.tag ?? '', review?.note ?? '', review?.favorite ? 'Да' : 'Нет',
    row.commentUrl || row.postUrl, row.reasons.map(reason => reason.value).join(', ')];
}

function quote(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function xml(value: string) {
  if (value.length > 32767) throw Error('В ячейке больше 32 767 символов. Используйте CSV.');
  return value.replace(/[^\u0020-\ud7ff\ue000-\ufffd\t\r\n\u{10000}-\u{10ffff}]/gu, '')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

export function csvPart(items: Observation[], first: boolean) {
  const rows = items.map(cells);
  if (first) rows.unshift(header);
  return new Blob([(first ? '\ufeff' : '') + rows.map(row => row.map(quote).join(';')).join('\r\n') + '\r\n'],
    { type: 'text/csv;charset=utf-8' });
}

export function exportFile(items: Observation[], format: 'xlsx' | 'csv') {
  if (format === 'csv') return csvPart(items, true);
  const rows = [header, ...items.map(cells)];
  const sheet = rows.map(row => '<row>' + row.map(value =>
    '<c t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>').join('') + '</row>').join('');
  const ns = 'http://schemas.openxmlformats.org';
  const main = ns + '/spreadsheetml/2006/main';
  const rel = ns + '/officeDocument/2006/relationships';
  const relation = (type: string, target: string) => strToU8(`<Relationships xmlns="${ns}/package/2006/relationships">
    <Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`);
  const bytes = zipSync({
    '[Content_Types].xml': strToU8(`<Types xmlns="${ns}/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    '_rels/.rels': relation('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': strToU8(`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Совпадения" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': relation('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet xmlns="${main}"><sheetData>${sheet}</sheetData></worksheet>`),
  });
  return new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
