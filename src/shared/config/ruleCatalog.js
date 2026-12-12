import { ruleCatalogLimits, telegramPages } from '../contracts/limits.js';
import { MAX_RULE_PRIORITY } from '../contracts/validation.js';
export { isRulePriority } from '../contracts/validation.js';

export const MEBIBYTE = 1024 ** 2;
export const EXCEL_SIGNIFICANT_DIGITS = 15;

export const ruleLimits = Object.freeze({
  ...ruleCatalogLimits,
  maxPageSize: telegramPages.maxSize,
  minPriority: 0,
  defaultPriority: 0,
  maxPriority: MAX_RULE_PRIORITY,
  maxImportEntries: 5000,
  maxImportBytes: 5 * MEBIBYTE,
  maxUnpackedWorkbookBytes: 32 * MEBIBYTE,
});
