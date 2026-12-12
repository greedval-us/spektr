// IPC clones its replies. Flat DTOs can share identity again when every field agrees.
export function sameFields<T extends object>(left: T, right: T, except?: keyof T) {
  for (const key in left) if (key !== except && left[key] !== right[key]) return false;
  for (const key in right) if (!Object.hasOwn(left, key)) return false;
  return true;
}

// Publish a fresh array for poll observers while keeping unchanged row props stable.
export function reconcileRows<T extends object>(
  rows: T[], previous: T[], key: (row: T) => string, equal: (row: T, old: T) => boolean = sameFields,
) {
  if (!previous.length || !rows.length) return rows;
  const byKey = new Map(previous.map(row => [key(row), row]));
  return rows.map(row => {
    const old = byKey.get(key(row));
    return old && (row === old || equal(row, old)) ? old : row;
  });
}
