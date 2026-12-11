// Keep history immutable so a failed or superseded request cannot advance the visible page.
export function pageCursors(history, direction, nextBeforeId) {
  if (direction === 'next' && nextBeforeId) return [...history, nextBeforeId];
  if (direction === 'previous' && history.length > 1) return history.slice(0, -1);
  return history;
}
