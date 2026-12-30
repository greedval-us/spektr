import { monitoringPageSize } from '../../config/workspace.js';
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import type { CaptureApi, Session } from '../../api/types.ts';
import { useCaptureApi, useSessionsApi } from '../../api/desktop.ts';
import { createPagePolling } from '../../shared/pagePolling.ts';
import { readMetrics } from '../../resources/sessionHealth.ts';
import { deliveryGoal, publicationGoal } from './collectionStatus.ts';
import { discussionCoverage } from './discussionCoverage.ts';

export type Report = Awaited<ReturnType<CaptureApi['listMonitoring']>>;
export type Source = Report['sources'][number];
type Writes = NonNullable<Report['writes']>;

function queueMetrics(title: string, stats: Writes['captures'] | undefined, showBytes = false) {
  if (!stats) return [];
  const count = (value: string) => BigInt(value || 0).toLocaleString('ru-RU');
  const mib = (Number(stats.pendingBytes) / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  const details = [
    ['В работе', stats.pendingRows.toLocaleString('ru-RU')],
    ...(showBytes ? [['Объём', mib + ' МиБ']] : []),
    ['Записано', count(stats.committedRows)], ['Ошибки записи', count(stats.failedRows)],
    ['Пакетов', count(stats.batches)], ['Последний пакет', Number(stats.batches) ? stats.lastBatchMs + ' мс' : '—'],
    ['Пауз', count(stats.pauses)],
  ];
  return [{ title, details, paused: stats.paused }];
}

export function useMonitoring() {
  const api = useCaptureApi();
  const directory = useSessionsApi();
  const report = shallowRef<Report>();
  const sessions = shallowRef<Session[]>([]);
  const search = ref('');
  const offset = ref(0);
  const busy = ref(false);
  const error = ref('');
  const notice = ref('');
  let active = true;
  let query = '';

  async function load(next = offset.value, term = query) {
    const [page, list] = await Promise.all([
      api.listMonitoring({ search: term, offset: next }), directory.listSessions(),
    ]);
    if (!active) return;
    let result = page;
    if (!page.sources.length && next) {
      next = 0;
      result = await api.listMonitoring({ search: term, offset: next });
      if (!active) return;
    }
    query = term;
    offset.value = next;
    report.value = { ...result, sources: result.sources.slice(0, monitoringPageSize) };
    sessions.value = list.sessions;
    error.value = '';
  }

  const poll = createPagePolling(load, cause => { error.value = cause.message; });
  function run(task: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    notice.value = '';
    void poll.refresh(task).finally(() => { busy.value = false; });
  }
  // A query typed during a request is submitted once the slot is free.
  let submitted = '';
  watch([search, busy], ([term, pending], _, cleanup) => {
    if (pending || term.trim() === submitted) return;
    const timer = setTimeout(() => refresh(), term.trim() ? 320 : 0);
    cleanup(() => clearTimeout(timer));
  });
  function refresh(next = 0) {
    run(async () => {
      if (!active) return;
      submitted = search.value.trim();
      await load(next, submitted);
    });
  }
  const noticeSource = ref('');
  function command(row: Source, action: string) {
    const { accountName, userId, chatId, revision } = row;
    run(async () => {
      if (!active) return;
      noticeSource.value = [accountName, userId, chatId].join(':');
      await api.controlSource({ accountName, userId, chatId, action, revision });
      if (!active) return;
      notice.value = action === 'retry'
        ? 'Запрошен повтор исчерпанных записей. Сервер проверит их партиями с учётом пауз Telegram.'
        : action === 'check'
          ? 'Проверка запрошена. Сервер учтёт паузы Telegram.' : 'Режим сбора сохранён.';
      await load();
    });
  }

  const metrics = computed(() => {
    const page = report.value;
    const performance = page?.performance;
    const online = sessions.value.filter(session => session.connected);
    const sum = (key: 'checkedMessages' | 'matchedMessages' | 'sweepRequests') =>
      online.reduce((total, session) => total + BigInt(session[key] || 0), 0n).toLocaleString('ru-RU');
    const usage = online.map(s => s.rpcActivity?.usage).filter(u => u?.messages != null);
    const budget = online.find(s => s.schedulerUsagePercent != null)?.schedulerUsagePercent;
    const requests = (key: 'messages' | 'live' | 'recovery' | 'background' | 'maintenance' | 'retry' | 'fresh' | 'join') =>
      usage.reduce((n, row) => n + (row?.[key] ?? 0), 0).toLocaleString('ru-RU');
    return {
      goal: deliveryGoal(performance),
      delivery: publicationGoal(performance?.commentDelivery),
      fresh: performance?.freshComments,
      coverage: discussionCoverage(page, online),
      resources: [
        performance?.cpuPercent != null && 'Ориентир загрузки CPU при наличии работы — 50–60%.',
        performance?.deliveryWidth != null && 'Лимит параллельной записи указан в комментариях на один обработчик.',
      ].filter(Boolean).join(' '),
      reads: readMetrics(online),
      usageScope: usage.length + ' из ' + online.length,
      requests: usage.length ? [
        ['Свежие сообщения', requests('messages')], ['Входящие события', requests('live')],
        ...(usage.some(u => u?.fresh != null) ? [['Свежие комментарии', requests('fresh')], ['Вступления', requests('join')]] : []),
        ['Восстановление истории', requests('recovery')], ['Фоновые операции', requests('background')],
        ['Служебные запросы', requests('maintenance')], ['Отложенные повторы', requests('retry')],
      ] : [],
      queues: [
        ...queueMetrics('Запись сообщений', page?.writes?.captures, true),
        ...queueMetrics('Запись повторов', page?.writes?.replies),
      ],
      summary: [
        ['Сессии онлайн', online.length + ' из ' + sessions.value.length],
        ['Источники', page?.total], ['Отстают', page?.delayed], ['С ошибками', page?.errors],
      ],
      details: [
        ...(performance?.cpuPercent != null ? [['Загрузка CPU сервера', performance.cpuPercent + '%']] : []),
        ...(performance?.deliveryWidth != null ? [['Одновременно на запись', performance.deliveryWidth]] : []),
        ...(budget != null ? [['Использовано лимита RPC за час', budget + '%']] : []),
        ['Проверки сообщений', sum('checkedMessages')], ['С совпадением', sum('matchedMessages')],
        ['Запросы за обход', sum('sweepRequests')], ['В очереди без архива', page?.pending],
        ...(page?.performance?.exhaustedReplies == null ? [['Попытки исчерпаны', page?.exhausted]] : []),
      ],
    };
  });
  onScopeDispose(() => { active = false; poll.stop(); });
  refresh();
  return { report, metrics, offset, search, error, notice, noticeSource, busy, refresh, command };
}
