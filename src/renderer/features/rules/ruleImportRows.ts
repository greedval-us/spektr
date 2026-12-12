import { EXCEL_SIGNIFICANT_DIGITS, isRulePriority, ruleLimits } from '../../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../../shared/config/telegram.js';
import { importText as text } from '../../resources/ruleImport.js';
import { rulesText } from '../../resources/rules.js';
import type { RuleInput } from '../../api/types.ts';

export type ImportedRule = Required<Omit<RuleInput, 'collectionId'>> & { row: number };
type Field = 'phrase' | 'sender' | 'priority' | 'comment';
const columns = new Map<string, Field>([
  ['слово', 'phrase'], ['фраза', 'phrase'], ['слово или фраза', 'phrase'], ['word', 'phrase'], ['phrase', 'phrase'],
  ['id', 'sender'], ['id отправителя', 'sender'], ['приоритет', 'priority'], ['priority', 'priority'],
  ['комментарий', 'comment'], ['comment', 'comment'],
]);

function headerFields(header: unknown[]) {
  const fields = header.map(cell => columns.get(String(cell ?? '').trim().toLowerCase()));
  if (!fields.includes('phrase') && !fields.includes('sender')) throw new Error(text.headers);
  const recognized = fields.filter(Boolean);
  if (new Set(recognized).size !== recognized.length) throw new Error(text.duplicateHeader);
  return fields;
}

function rowValues(cells: unknown[], fields: (Field | undefined)[], row: number) {
  const values: Partial<Record<Field, string>> = {};
  for (const [column, cell] of cells.entries()) {
    if (cell == null) continue;
    if (typeof cell !== 'number' && typeof cell !== 'string') throw new Error(text.atRow(row, text.badText));
    const value = String(cell).trim();
    if (!value) continue;
    if (value.includes('\0') || !value.isWellFormed()) throw new Error(text.atRow(row, text.badText));
    const field = fields[column];
    if (!field) throw new Error(text.atRow(row, text.missingHeader));
    if (field === 'sender' && typeof cell === 'number' && cell >= 10 ** EXCEL_SIGNIFICANT_DIGITS) {
      throw new Error(text.atRow(row, text.numericId));
    }
    values[field] = value;
  }
  return values;
}

export function parseRuleRows(rows: unknown[][]): ImportedRule[] {
  const fields = headerFields(rows[0] ?? []);
  const rules: ImportedRule[] = [];
  for (let index = 1; index < rows.length; index++) {
    const row = index + 1;
    const { phrase, sender, priority, comment = '' } = rowValues(rows[index] ?? [], fields, row);
    if (!phrase && !sender) {
      if (priority || comment) throw new Error(text.atRow(row, text.missingValue));
      continue;
    }
    if (sender && !isPositiveId(sender)) throw new Error(text.atRow(row, rulesText.badSenderId));
    const numericPriority = Number(priority ?? ruleLimits.defaultPriority);
    if (priority && (!/^\d+$/.test(priority) || !isRulePriority(numericPriority))) {
      throw new Error(text.atRow(row, text.badPriority));
    }
    const metadata = { row, priority: numericPriority, comment };
    if (phrase) rules.push({ ...metadata, kind: 'phrase', value: phrase });
    if (sender) rules.push({ ...metadata, kind: 'sender', value: sender });
    if (rules.length > ruleLimits.maxImportEntries) throw new Error(text.tooMany);
  }
  if (!rules.length) throw new Error(text.empty);
  return rules;
}
