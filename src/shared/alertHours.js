/** @param {number} start @param {number} end @param {number} [hour] */
export function withinAlertHours(start, end, hour = new Date().getHours()) {
  return start === end || (start < end ? start <= hour && hour < end : hour >= start || hour < end);
}
