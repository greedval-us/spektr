export const duration = (ms: number, maximumFractionDigits = 2) => ms < 1000 ? ms + ' мс' :
  (ms / 1000).toLocaleString('ru-RU', { maximumFractionDigits }) + ' с';

export function discussionLag(seconds: number | undefined, behind: boolean) {
  if (seconds == null) return 'Нет замера';
  if (!seconds) return behind ? 'Меньше секунды' : 'Без отставания';
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return Math.floor(hours / 24) + ' дн. ' + hours % 24 + ' ч';
  if (hours) return hours + ' ч ' + minutes % 60 + ' мин';
  if (minutes) return minutes + ' мин ' + seconds % 60 + ' с';
  return seconds + ' с';
}
