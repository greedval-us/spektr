import { healthTime } from '../../resources/sessionHealth.ts';
import type { Source } from './useMonitoring.ts';

const states = new Map([
  ['archived', 'В архиве после выхода'], ['live', 'Сбор активен'], ['initializing', 'Первичная проверка'],
  ['catching_up', 'Догрузка истории'], ['boundary_unresolved', 'Начало истории не подтверждено'],
  ['stalled', 'Нет прогресса'], ['throttled', 'Пауза Telegram'],
  ['review', 'Ответы требуют проверки'], ['retrying', 'Ожидается повтор'],
  ['unavailable', 'Нет доступа'], ['protected', 'Сохранение запрещено'],
  ['paused', 'Сбор приостановлен'], ['offline', 'Сессия отключена'],
  ['no_rules', 'Нет активных правил'], ['error', 'Ошибка сбора'],
]);

const reasons = new Map([
  ['empty', 'Telegram не вернул запись перед началом мониторинга.'],
  ['wrong_peer', 'В ответе Telegram указан другой чат.'],
  ['invalid', 'В ответе отсутствует корректная дата или ID.'],
  ['not_before', 'Найденная запись относится к периоду мониторинга.'],
  ['no_progress', 'Поиск не продвинулся за проверенную страницу.'],
  ['empty_page', 'Telegram вернул пустую страницу истории.'],
  ['stale_page', 'Вся страница предшествует началу мониторинга.'],
]);

const queueStates = new Map([
  ['active', 'Активная проверка'], ['awaiting_approval', 'Ожидает одобрения заявки'],
  ['unavailable', 'Нет доступа к чату'], ['archived', 'В архиве после выхода'],
  ['paused', 'На паузе'], ['exhausted', 'Попытки исчерпаны'],
]);

export const queueStateLabel = (key?: string) => queueStates.get(key ?? '');

type Access = Pick<Source, 'accessStatus' | 'paused' | 'mode'>;
type Retry = { retryAt: string; queueState?: string | undefined };

export function scheduledReply(source: Access, item: Retry) {
  if (!item.retryAt || !Number.isFinite(Date.parse(item.retryAt))) return false;
  if (item.queueState && item.queueState !== 'active') return false;
  // Older servers expose a raw timestamp even when the source is suspended.
  return !source.paused && source.mode !== 'off' &&
    !['awaiting_approval', 'membership_missing', 'detached', 'archived'].includes(source.accessStatus ?? '');
}

const dispositions = new Map([
  ['blocked', 'Ограничен доступ или сбор приостановлен'],
  ['transient', 'Временная ошибка'], ['missing', 'Запись не найдена'],
  ['review', 'Нужна проверка'], ['pending', 'В очереди'],
]);

export const collectionStatus = (state?: string) => states.get(state ?? '');
export const dispositionLabel = (key?: string) => dispositions.get(key ?? '');

type Sample = { boundaryReason?: string | undefined; retryAt?: string | undefined };
export function boundaryInfo(sample?: Sample | null) {
  if (!sample?.boundaryReason) return;
  // Discussion retryAt is int64 epoch milliseconds. Reply queue timestamps are ISO strings.
  const ms = Number(sample.retryAt);
  const valid = Number.isSafeInteger(ms) && ms > 0 && ms <= 8640000000000000;
  return {
    reason: reasons.get(sample.boundaryReason) ?? 'Не удалось подтвердить начало истории.',
    time: valid ? healthTime(new Date(ms).toISOString()) : undefined,
  };
}
