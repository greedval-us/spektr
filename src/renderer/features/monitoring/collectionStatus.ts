import { healthTime } from '../../resources/sessionHealth.ts';
import type { Report, Source } from './useMonitoring.ts';

type Delivery = Pick<NonNullable<Report['performance']>, 'measuredComments' | 'onTimeComments'>;

export function publicationGoal(data: NonNullable<Report['performance']>['commentDelivery']) {
  if (!data || data.onTime > data.count) return;
  const { count, onTime } = data;
  const misses = ([['30 мин', data.late30m], ['5 мин', data.late5m]] as const)
    .flatMap(([period, evidence]) => {
      if (!evidence) return [];
      const { waiting, unchecked, unknown } = evidence;
      const total = waiting + unchecked + unknown;
      return total ? [{ period, total, waiting, unchecked, unknown }] : [];
    });
  return {
    ...data, misses,
    share: count ? (Math.floor(onTime * 10000 / count) / 100).toLocaleString('ru-RU') + '%' : '',
    period: data.fromAt ? healthTime(data.fromAt) + ' – ' + healthTime(data.untilAt) : '',
  };
}

// A late backfill belongs in the hourly target but not in the fresh-comment P95.
// Compare the exact counts and never round a near miss up to the target.
export function deliveryGoal(performance?: Delivery | null) {
  const { measuredComments: total, onTimeComments: onTime } = performance ?? {};
  if (total == null || onTime == null || onTime > total) return;
  if (!total) return { met: null, share: '', counts: '' };
  return {
    met: onTime * 100 >= total * 95,
    share: (Math.floor(onTime * 1000 / total) / 10).toLocaleString('ru-RU') + '%',
    counts: onTime.toLocaleString('ru-RU') + ' из ' + total.toLocaleString('ru-RU'),
  };
}

const states = new Map([
  ['archived', 'В архиве после выхода'], ['live', 'Сбор активен'], ['initializing', 'Первичная проверка'],
  ['catching_up', 'Догрузка истории'], ['boundary_unresolved', 'Начало истории не подтверждено'],
  ['stalled', 'Нет прогресса'], ['throttled', 'Пауза Telegram'],
  ['review', 'Сообщения требуют проверки'], ['retrying', 'Ожидается повтор'],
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
  ['archived_protected', 'В архиве из-за ограничений Telegram'],
  ['archived_before_join', 'В архиве · до вступления или начала сбора'],
  ['review_wait', 'Ожидает разовой проверки'],
  ['paused', 'На паузе'], ['exhausted', 'Попытки исчерпаны'],
]);

export const queueStateLabel = (key?: string) => queueStates.get(key ?? '');

type Archive = Pick<Source, 'archivedReplies' | 'protectedReplies' | 'beforeJoinReplies'>;

// The original field belongs exclusively to departed chats. A 033 server
// omits the two per-message counters, so only show values it supplied.
export function archiveCounts({ archivedReplies, protectedReplies, beforeJoinReplies }: Archive) {
  const counts: [string, number][] = [];
  if (archivedReplies != null) counts.push(['В архиве после выхода', archivedReplies]);
  if (protectedReplies != null) counts.push(['В архиве из-за ограничений Telegram', protectedReplies]);
  if (beforeJoinReplies != null) counts.push(['Архив · до вступления или начала сбора', beforeJoinReplies]);
  return counts;
}

export function rootSummary({ missingRoots, dependentReplies }: Pick<Source, 'missingRoots' | 'dependentReplies'>) {
  if (missingRoots == null || dependentReplies == null) return;
  return `Разных исходных сообщений без подтверждения · ${missingRoots}. Связанных проверок · ${dependentReplies}.`;
}

type Access = Pick<Source, 'accessStatus' | 'paused' | 'mode' | 'state'>;
type Retry = { retryAt: string; queueState?: string | undefined };

// A guest reader may predate the explicit accessStatus field.
export const guestReader = (source: Access) => source.state === 'visitor';

// Legacy servers can expose raw deadlines and due counts for a suspended source.
// Only failed and in-progress joins can have a separate guest reading grant.
export function allowsReplySchedule({ accessStatus, paused, mode, state }: Access) {
  if (paused || mode === 'off' || ['paused', 'archived', 'protected', 'unavailable'].includes(state)) return false;
  return !accessStatus || accessStatus === 'failed' || accessStatus === 'joining';
}

export function scheduledReply(source: Access, item: Retry) {
  if (!item.retryAt || !Number.isFinite(Date.parse(item.retryAt))) return false;
  if (item.queueState && item.queueState !== 'active') return false;
  return allowsReplySchedule(source);
}

export function reviewTime(item: { queueState?: string | undefined; reviewAfter?: string | undefined }, source: Access) {
  if (source.accessStatus || guestReader(source) || !allowsReplySchedule(source)) return;
  if (item.queueState === 'review_wait' && item.reviewAfter && Number.isFinite(Date.parse(item.reviewAfter))) {
    return healthTime(item.reviewAfter);
  }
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
