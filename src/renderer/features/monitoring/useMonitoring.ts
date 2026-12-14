import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import type { CaptureApi, Session } from '../../api/types.ts';
import { useCaptureApi, useSessionsApi } from '../../api/desktop.ts';
import { createPagePolling } from '../../shared/pagePolling.ts';

type Report = Awaited<ReturnType<CaptureApi['listMonitoring']>>;
type Source = Report['sources'][number];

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

  async function load() {
    const [page, list] = await Promise.all([
      api.listMonitoring({ search: query, offset: offset.value }), directory.listSessions(),
    ]);
    if (!active) return;
    if (!page.sources.length && offset.value) {
      offset.value = 0;
      report.value = await api.listMonitoring({ search: query, offset: 0 });
    } else report.value = page;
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
  function refresh(next = 0) {
    run(async () => {
      if (!active) return;
      query = search.value.trim();
      offset.value = next;
      await load();
    });
  }
  function command(row: Source, action: string) {
    const { accountName, userId, chatId, revision } = row;
    run(async () => {
      if (!active) return;
      await api.controlSource({ accountName, userId, chatId, action, revision });
      if (!active) return;
      notice.value = action === 'check' || action === 'retry'
        ? 'Проверка запрошена. Сервер учтёт паузы Telegram.' : 'Режим сбора сохранён.';
      await load();
    });
  }

  const metrics = computed(() => {
    const page = report.value;
    const online = sessions.value.filter(session => session.connected);
    const sum = (key: 'checkedMessages' | 'matchedMessages' | 'sweepRequests') =>
      online.reduce((total, session) => total + BigInt(session[key] || 0), 0n).toLocaleString('ru-RU');
    return [
      ['Активные сессии', online.length + ' из ' + sessions.value.length],
      ['Проверки сообщений', sum('checkedMessages')], ['С совпадением', sum('matchedMessages')],
      ['Запросы за обход', sum('sweepRequests')], ['Источники', page?.total], ['Отстают', page?.delayed],
      ['С ошибками', page?.errors], ['Ожидают повтора', page?.pending], ['Попытки исчерпаны', page?.exhausted],
    ];
  });
  onScopeDispose(() => { active = false; poll.stop(); });
  refresh();
  return { report, metrics, offset, search, error, notice, busy, refresh, command };
}
