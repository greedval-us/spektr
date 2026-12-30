import type { Session } from '../api/types.ts';
import { sessionText } from './sessions.js';

const connections: Record<string, string> = {
  connecting: 'Подключение', recovering: 'Восстановление', login_required: 'Требуется вход',
  error: 'Ошибка подключения', offline: sessionText.disconnected, online: sessionText.connected,
};

const collection: Record<string, string> = {
  retrying: 'Ожидается повторная проверка', lagging: 'Есть отставание', pending: 'Ожидается проверка', scanning: 'Проверка истории', current: 'Обход завершён',
  no_rules: 'Нет активных правил', waiting: 'Пауза Telegram', stale: 'Проверка задерживается',
  error: 'Ошибка проверки',
};

const reading: Record<string, string> = {
  ...collection, current: 'История проверена', visitor: 'Доступно без вступления', unavailable: 'Нет доступа к истории',
  protected: 'Сохранение запрещено', paused: 'Сбор приостановлен', offline: 'Сессия отключена',
  recovering: 'Догрузка истории', stalled: 'Нет прогресса',
  checking: 'Проверяется', unknown_peer: 'ID чата неизвестен',
};

export const healthText = {
  requests: 'Запросы за текущую минуту / 60 минут / 24 часа', queued: 'В очереди Telegram',
  accountGap: 'Интервал запросов аккаунта, мс', recovering: 'Восстановление после FloodWait',
  idle: 'Без повторной проверки за обход (форумы / обсуждения)',
  queueTime: 'Среднее ожидание в очереди, мс', shared: 'Объединённые обращения',
  usage: 'Запросы по приоритету с момента подключения',
  interactive: 'Ручные проверки', live: 'Входящие события', background: 'Фоновые операции',
  messages: 'Свежие сообщения', recovery: 'Восстановление истории', maintenance: 'Служебные запросы',
  retryRequests: 'Отложенные повторы', probes: 'Проверки связи',
  latency: 'Среднее время ответа, мс', waits: 'Паузы Flood Wait', methods: 'Методы Telegram',
  methodCounts: 'Запросы / Flood Wait с момента подключения',
  details: 'Диагностика', retry: 'Следующая попытка', wait: 'Ожидание до', lastRequest: 'Ответ Telegram',
  lastMessage: 'Последнее событие с сообщением', lastSweep: 'Последний успешный обход', lastSync: 'Синхронизация групп',
  deferred: 'Проверка комментариев отложена', discussions: 'Каналов с отложенной проверкой комментариев',
  discussionScope: 'В число отложенных за последний успешный обход входят каналы, где остались страницы комментариев.',
  checked: 'Проверок сообщений', matched: 'Проверок с совпадением', failed: 'Чатов с ошибками',
  restricted: 'Telegram ограничил операции', syncing: 'Синхронизация групп', syncError: 'Ошибка синхронизации групп',
  scope: 'Счётчики сообщений ведутся с момента подключения. Повторная проверка сообщения учитывается отдельно.',
  empty: 'Ещё нет данных',
};

// Repeated pages are nonempty. Cache hits never enter the page denominator.
// Only show totals for which all participating sessions supplied data.
export function readMetrics(sessions: readonly Session[]) {
  const rows: [string, string][] = [];
  let total = 0, empty = 0, repeated = 0, hits = 0;
  let pagesKnown = sessions.length > 0, hitsKnown = sessions.length > 0;
  for (const { rpcActivity: rpc } of sessions) {
    if (rpc?.cacheHits == null) hitsKnown = false;
    else hits += rpc.cacheHits;
    if (rpc?.pageReads == null || rpc.emptyPages == null || rpc.repeatedPages == null ||
        rpc.emptyPages + rpc.repeatedPages > rpc.pageReads) {
      pagesKnown = false;
      continue;
    }
    total += rpc.pageReads;
    empty += rpc.emptyPages;
    repeated += rpc.repeatedPages;
  }
  if (pagesKnown) {
    const share = (count: number) => count.toLocaleString('ru-RU') + (total
      ? ' · ' + (100 * count / total).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%' : '');
    rows.push(['Прочитано страниц', total.toLocaleString('ru-RU')],
      ['Страницы с изменениями', share(total - empty - repeated)],
      ['Пустые страницы', share(empty)], ['Повторные страницы', share(repeated)]);
  }
  if (hitsKnown) rows.push(['Попадания в кеш', hits.toLocaleString('ru-RU')]);
  return rows;
}

const clock = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'medium' });
export function healthTime(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? clock.format(timestamp) : healthText.empty;
}

function label(labels: Record<string, string>, state?: string) {
  return state && Object.hasOwn(labels, state) ? labels[state] : undefined;
}

export function connectionLabel(session: Pick<Session, 'connected' | 'connectionState'>) {
  return label(connections, session.connectionState) ?? (session.connected ? sessionText.connected : sessionText.disconnected);
}
export const collectionLabel = (state?: string) => label(collection, state);
export const readingLabel = (state?: string) => label(reading, state);

const replyReasons = new Map([
  ['queued', 'Ожидают первой проверки'], ['paused', 'Пауза или истёк доступ'],
  ['transient', 'Временный сбой'], ['access', 'Нет доступа к чату'],
  ['missing', 'Сообщение недоступно'], ['before_join', 'До вступления в чат или начала сбора'],
  ['unknown', 'Причина не записана'],
  ['root_missing', 'Исходное сообщение не найдено'],
  ['root_restricted', 'Доступ к исходному сообщению ограничен'],
  ['root_unverified', 'Связь с исходным сообщением не подтверждена'],
  ['unresolved', 'Ранее не удалось подтвердить контекст. Подробности не записаны'], ['request_failed', 'Ошибка запроса'],
]);

export function replyReasonLabel(reason: string) {
  return replyReasons.get(reason) ?? 'Причина не записана';
}
