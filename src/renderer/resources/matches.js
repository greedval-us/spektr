export const matchesText = {
  search: 'Поиск',
  searchHint: 'Найти совпадения…',
  kind: 'Тип',
  allKinds: 'Все типы',
  message: 'Сообщение',
  comment: 'Комментарий',
  minPriority: 'Приоритет от',
  anyPriority: 'Любой',
  priorityHint: (minimum, maximum) => 'Введите целое число от ' + minimum + ' до ' + maximum + '.',
  source: 'Время и источник',
  content: 'Событие',
  reasons: 'Сработавшие правила',
  moreReasons: count => 'Ещё причин · ' + count,
  collapseReasons: 'Свернуть причины',
  empty: 'Совпадений пока нет.',
  filteredEmpty: 'По выбранным условиям совпадений нет.',
  noText: 'Без текста',
  loading: 'Загружаем совпадения…',
  loadFailed: 'Не удалось загрузить совпадения.',
  openFailed: 'Не удалось открыть ссылку Telegram.',
  navigation: 'Страницы совпадений',
  unreadCount: count => 'Непросмотренных совпадений: ' + count,
  post: 'Открыть пост',
  openComment: 'Открыть комментарий',
  expand: 'Показать полностью',
  collapse: 'Свернуть текст',
  session: 'Сессия',
  sender: 'Отправитель',
  matched: 'В тексте',
};

const dateTime = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'medium' });
export function formatMatchTime(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? dateTime.format(time) : '—';
}
