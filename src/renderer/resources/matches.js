export const matchesText = {
  search: 'Поиск',
  searchHint: 'Поиск…',
  kind: 'Тип',
  allKinds: 'Все типы',
  kindFilters: { message: 'Сообщения и посты', comment: 'Комментарии' },
  message: 'Сообщение',
  chatMessage: 'Сообщение в чате',
  post: 'Пост',
  comment: 'Комментарий',
  previousMatch: 'До правки',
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
  unreadCount: count => 'Непрочитанных совпадений: ' + count,
  openPost: 'Открыть пост',
  openMessage: 'Открыть сообщение',
  openComment: 'Открыть комментарий',
  checking: { post: 'Проверяем пост…', message: 'Проверяем сообщение…', comment: 'Проверяем комментарий…' },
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
