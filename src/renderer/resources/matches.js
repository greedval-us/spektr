export const matchesText = {
  search: 'Поиск',
  searchHint: 'Найти совпадения…',
  kind: 'Тип',
  allKinds: 'Все типы',
  message: 'Сообщение',
  comment: 'Комментарий',
  minPriority: 'Приоритет от',
  anyPriority: 'Любой',
  /** @param {number} minimum @param {number} maximum */
  priorityHint: (minimum, maximum) => 'Введите целое число от ' + minimum + ' до ' + maximum + '.',
  source: 'Время и источник',
  content: 'Событие',
  reasons: 'Сработавшие правила',
  /** @param {number} count */
  moreReasons: count => 'Ещё причин · ' + count,
  collapseReasons: 'Свернуть причины',
  empty: 'Совпадений пока нет.',
  filteredEmpty: 'По выбранным условиям совпадений нет.',
  noText: 'Без текста',
  loading: 'Загружаем совпадения…',
  loadFailed: 'Не удалось загрузить совпадения.',
  openFailed: 'Не удалось открыть ссылку Telegram.',
  navigation: 'Страницы совпадений',
  /** @param {string} count */
  unreadCount: count => 'Непросмотренных совпадений: ' + count,
  post: 'Открыть пост',
  openComment: 'Открыть комментарий',
  expand: 'Показать полностью',
  collapse: 'Свернуть текст',
  session: 'Сессия',
  sender: 'Отправитель',
  matched: 'В тексте',
};

const clock = new Intl.DateTimeFormat('ru-RU', { timeStyle: 'medium' });
const date = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short' });
/** @param {string} value */
export function matchTimestamp(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? { clock: clock.format(time), date: date.format(time) } : { clock: '—', date: '' };
}

const dateTime = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'medium' });
/** @param {string} value */
export function formatMatchTime(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? dateTime.format(time) : '—';
}
