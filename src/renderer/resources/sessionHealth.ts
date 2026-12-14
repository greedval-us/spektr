import type { Session } from '../api/types.ts';
import { sessionText } from './sessions.js';

const connections: Record<string, string> = {
  connecting: 'Подключение', recovering: 'Восстановление', login_required: 'Требуется вход',
  error: 'Ошибка подключения', offline: sessionText.disconnected, online: sessionText.connected,
};

const collection: Record<string, string> = {
  pending: 'Ожидается проверка', scanning: 'Проверка истории', current: 'История проверена',
  no_rules: 'Нет активных правил', waiting: 'Пауза Telegram', stale: 'Проверка задерживается',
  error: 'Ошибка проверки',
};

const reading: Record<string, string> = {
  ...collection, visitor: 'Доступно без вступления', unavailable: 'Нет доступа к истории',
  protected: 'Сохранение запрещено', paused: 'Сбор приостановлен', offline: 'Сессия отключена',
  checking: 'Проверяется', unknown_peer: 'ID чата неизвестен',
};

export const healthText = {
  details: 'Диагностика', retry: 'Следующая попытка', wait: 'Ожидание до', lastRequest: 'Ответ Telegram',
  lastMessage: 'Последнее событие с сообщением', lastSweep: 'Полный обход', lastSync: 'Синхронизация групп',
  checked: 'Проверок сообщений', matched: 'Проверок с совпадением', failed: 'Чатов с ошибками',
  restricted: 'Telegram ограничил операции', syncing: 'Синхронизация групп', syncError: 'Ошибка синхронизации групп',
  scope: 'Счётчики с момента подключения. Повторная проверка сообщения учитывается отдельно.',
  empty: 'Ещё нет данных',
};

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
