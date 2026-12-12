import { isRulePriority, ruleLimits } from '../../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../../shared/config/telegram.js';
import { importText as text } from '../../resources/ruleImport.js';
import { rulesText } from '../../resources/rules.js';
import type { RuleInput } from '../../api/types.ts';
import { RuleImportColumns, type RuleRow } from './RuleImportColumns.ts';

export type ImportedRule = Required<Omit<RuleInput, 'collectionId'>> & { row: number };

function readPriority(priority: string | undefined, row: number) {
  if (priority === undefined) return ruleLimits.defaultPriority;
  const value = Number(priority);
  if (!/^\d+$/.test(priority) || !isRulePriority(value)) throw new Error(text.atRow(row, text.badPriority));
  return value;
}

function rulesFromRow({ phrase, sender, priority, comment = '' }: RuleRow, row: number): ImportedRule[] {
  if (!phrase && !sender) {
    if (priority || comment) throw new Error(text.atRow(row, text.missingValue));
    return [];
  }
  if (sender && !isPositiveId(sender)) throw new Error(text.atRow(row, rulesText.badSenderId));
  const metadata = { row, priority: readPriority(priority, row), comment };
  const rules: ImportedRule[] = [];
  if (phrase) rules.push({ ...metadata, kind: 'phrase', value: phrase });
  if (sender) rules.push({ ...metadata, kind: 'sender', value: sender });
  return rules;
}

export function parseRuleRows(rows: readonly (readonly unknown[])[]): ImportedRule[] {
  const columns = new RuleImportColumns(rows[0] ?? []);
  const rules: ImportedRule[] = [];
  for (let index = 1; index < rows.length; index++) {
    const row = index + 1;
    rules.push(...rulesFromRow(columns.read(rows[index] ?? [], row), row));
    if (rules.length > ruleLimits.maxImportEntries) throw new Error(text.tooMany);
  }
  if (!rules.length) throw new Error(text.empty);
  return rules;
}
