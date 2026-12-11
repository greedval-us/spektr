export const MEBIBYTE = 1024 ** 2;
export const EXCEL_SIGNIFICANT_DIGITS = 15;

export const ruleLimits = Object.freeze({
  maxPageSize: 100,
  maxOffset: 0xffffffff,
  minPriority: 0,
  defaultPriority: 0,
  maxPriority: 0x7fffffff,
  maxImportEntries: 5000,
  maxBatchEntries: 100,
  maxImportBytes: 5 * MEBIBYTE,
  maxUnpackedWorkbookBytes: 32 * MEBIBYTE,
});

export function isRulePriority(value) {
  return Number.isInteger(value) && value >= ruleLimits.minPriority && value <= ruleLimits.maxPriority;
}
