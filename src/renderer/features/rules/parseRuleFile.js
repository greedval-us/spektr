import Papa from 'papaparse';
import { unzipSync } from 'fflate';
import { readSheet } from 'read-excel-file/universal-single-thread';
import { ruleLimits } from '../../../shared/config/ruleCatalog.js';
import { importText as text } from '../../resources/ruleImport.js';
import { parseRuleRows } from './ruleImportRows.ts';

/** @param {ArrayBuffer} buffer */
function csvRows(buffer) {
  const bytes = new Uint8Array(buffer);
  let csv;
  if (bytes[0] === 255 && bytes[1] === 254) {
    csv = new TextDecoder('utf-16le').decode(bytes);
  } else {
    try { csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { csv = new TextDecoder('windows-1251').decode(bytes); }
  }
  const header = csv.split(/[\r\n]/, 1)[0] ?? '';
  const delimiter = header.includes(';') ? ';' : header.includes('\t') ? '\t' : ',';
  const result = Papa.parse(csv, { delimiter });
  if (result.errors.length) throw new Error(text.badCsv);
  return result.data;
}

/** @param {File} file */
async function workbookRows(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let unpackedBytes = 0;
  try {
    // Read the ZIP directory without inflating entries before handing the workbook to the reader.
    unzipSync(bytes, { filter(entry) {
      unpackedBytes += entry.originalSize;
      return false;
    } });
  } catch { throw new Error(text.badWorkbook); }
  if (unpackedBytes > ruleLimits.maxUnpackedWorkbookBytes) throw new Error(text.largeWorkbook);
  try { return await readSheet(bytes); }
  catch { throw new Error(text.badWorkbook); }
}

/** @param {File} file */
export async function parseRuleFile(file) {
  if (file.size > ruleLimits.maxImportBytes) throw new Error(text.tooLarge);
  if (/\.csv$/i.test(file.name)) return parseRuleRows(csvRows(await file.arrayBuffer()));
  if (/\.xlsx$/i.test(file.name)) return parseRuleRows(await workbookRows(file));
  throw new Error(text.badExtension);
}
