import { EXCEL_SIGNIFICANT_DIGITS } from '../../../shared/config/ruleCatalog.js';
import { importText as text } from '../../resources/ruleImport.js';

type Field = 'phrase' | 'sender' | 'priority' | 'comment';
export type RuleRow = Partial<Record<Field, string>>;
const columns = new Map<string, Field>([
  ['слово', 'phrase'], ['фраза', 'phrase'], ['слово или фраза', 'phrase'], ['word', 'phrase'], ['phrase', 'phrase'],
  ['id', 'sender'], ['id отправителя', 'sender'], ['приоритет', 'priority'], ['priority', 'priority'],
  ['комментарий', 'comment'], ['comment', 'comment'],
]);

function cellText(cell: unknown, row: number) {
  if (cell == null) return '';
  if (typeof cell !== 'number' && typeof cell !== 'string') throw new Error(text.atRow(row, text.badText));
  const value = String(cell).trim();
  if (value.includes('\0') || !value.isWellFormed()) throw new Error(text.atRow(row, text.badText));
  return value;
}

// Bind the file's header once. A numeric Excel ID may already have lost precision.
export class RuleImportColumns {
  readonly #fields: (Field | undefined)[];

  constructor(header: readonly unknown[]) {
    this.#fields = header.map(cell => columns.get(String(cell ?? '').trim().toLowerCase()));
    if (!this.#fields.includes('phrase') && !this.#fields.includes('sender')) throw new Error(text.headers);
    const recognized = this.#fields.filter(Boolean);
    if (new Set(recognized).size !== recognized.length) throw new Error(text.duplicateHeader);
  }

  read(cells: readonly unknown[], row: number): RuleRow {
    const values: RuleRow = {};
    for (const [column, cell] of cells.entries()) {
      const value = cellText(cell, row);
      if (!value) continue;
      const field = this.#fields[column];
      if (!field) throw new Error(text.atRow(row, text.missingHeader));
      if (field === 'sender' && typeof cell === 'number' && cell >= 10 ** EXCEL_SIGNIFICANT_DIGITS) {
        throw new Error(text.atRow(row, text.numericId));
      }
      values[field] = value;
    }
    return values;
  }
}
