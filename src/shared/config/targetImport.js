// Bound the whole paste independently of the much smaller per-RPC batch.
export const targetImportLimits = Object.freeze({ maxCodeUnits: 5_000_000, maxLines: 100_000, linesPerTurn: 4096 });

/** @param {unknown} text */
export function fitsTargetImport(text) {
  if (typeof text !== 'string' || text.length > targetImportLimits.maxCodeUnits) return false;
  const separator = /\r\n|[\r\n]/g;
  let lines = 0;
  while (separator.test(text)) {
    // A final line break terminates the last row without starting another.
    if (++lines === targetImportLimits.maxLines) return separator.lastIndex === text.length;
  }
  return true;
}
