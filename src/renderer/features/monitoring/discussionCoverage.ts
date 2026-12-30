import type { Session } from '../../api/types.ts';
import type { Report } from './useMonitoring.ts';
import { discussionLag } from './discussionLag.ts';

type Coverage = NonNullable<NonNullable<Report['performance']>['discussionCoverage']>;

const riskLabels = new Map([
  ['telegram_wait', 'пауза Telegram'],
  ['slowdown', 'замедлена отправка запросов'],
  ['rpc_load', 'высокая нагрузка на RPC'],
  ['queue', 'долгое ожидание в очереди сессии'],
  ['recovery', 'идёт догрузка истории'],
  ['insufficient_capacity', 'сессии может не хватить времени на обход'],
  ['stale_session', 'нет прогресса или ошибка сессии'],
]);

function riskCauses(risks: string[]) {
  // Overdue is the measured outcome in the 300 s column, not an explanation.
  const names = risks.filter(code => code !== 'overdue').map(code => riskLabels.get(code)).filter(Boolean);
  return [...new Set(names)].join(', ');
}

function ages(data: Coverage) {
  // The older minute thresholds include the boundary. Never relabel them as strict.
  const strict = ([
    ['Свыше 180 с', data.unchecked180s], ['Свыше 210 с', data.unchecked210s],
    ['Свыше 240 с', data.unchecked240s], ['Свыше 300 с', data.unchecked300s],
  ] as const).filter(([, count]) => count != null);
  return strict.length ? strict : [
    ['От 3 мин', data.unchecked3m], ['От 5 мин', data.unchecked5m],
    ['От 10 мин', data.unchecked10m], ['От 15 мин', data.unchecked15m],
  ] as const;
}

// A session reports an ETA only for its own largest measured gap.
// Never use a faster session's ETA for another session or for the full queue.
function progress(sessions: readonly Session[]) {
  let fresh: number | undefined;
  let lag: number | undefined;
  let eta: number | undefined;
  for (const { freshCommentSeconds, commentLagSeconds, commentEtaSeconds } of sessions) {
    if (freshCommentSeconds != null) fresh = Math.max(fresh ?? 0, freshCommentSeconds);
    if (commentLagSeconds != null && (lag == null || commentLagSeconds > lag)) {
      lag = commentLagSeconds;
      eta = commentEtaSeconds;
    }
  }
  return {
    fresh: discussionLag(fresh, false), history: discussionLag(lag, false),
    eta: lag && eta ? '≈ ' + discussionLag(eta, false) : undefined,
  };
}

function possibleCauses(data: Coverage, sessions: readonly Session[], writes: Report['writes']) {
  const causes: string[] = [];
  if (writes?.captures?.paused || writes?.replies?.paused) causes.push('приостановлена запись в базу');
  if (data.atRisk != null || data.risks?.length) {
    if (data.atRisk || data.unchecked300s) causes.push(riskCauses(data.risks ?? []));
    return causes.filter(Boolean).join(', ');
  }
  if (sessions.some(s => s.collectionState === 'waiting' || s.rpcActivity?.recovering)) causes.push('пауза или восстановление после ограничения Telegram');
  if (sessions.some(s => s.stalledDiscussions)) causes.push('догрузка истории без прогресса');
  if (data.unchecked5m && (data.averageQueueMs > 5000 ||
      sessions.some(s => s.assignmentReason === 'global_capacity' || s.assignmentReason === 'local_capacity'))) {
    causes.push('нагрузка на очередь запросов');
  }
  if (data.total && data.unchecked5m && data.withoutNotifications === data.total) causes.push('сбор зависит от плановых проверок без уведомлений');
  return causes.join(', ');
}

export function discussionCoverage(report: Report | undefined, online: readonly Session[]) {
  const data = report?.performance?.discussionCoverage;
  if (!data) return;
  const span = data.observedSeconds;
  return {
    ...data, ...progress(online),
    ages: ages(data),
    sweep: data.sweepSeconds == null ? undefined : data.sweepSeconds + ' с',
    recent: ([
      ['Все отправленные RPC', data.requests5m], ['Запросы проверок', data.discussionRequests5m],
      ['Проверки обсуждений', data.checks5m], ['Проверки свежих', data.freshChecks5m],
    ] as const).filter(([, count]) => count != null),
    causes: possibleCauses(data, online, report?.writes),
    observed: span >= 3600 ? undefined : span >= 60 ? Math.floor(span / 60) + ' мин' : span + ' с',
    perCheck: data.requestsPerCheck?.toLocaleString('ru-RU', { maximumFractionDigits: 2 }),
    wait: data.requests ? data.averageQueueMs.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' мс' : 'Нет замера',
    busy: data.queueBusyPercent.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%',
  };
}
