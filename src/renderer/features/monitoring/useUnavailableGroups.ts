import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { useCaptureApi } from '../../api/desktop.ts';
import type { UnavailableFilter } from '../../api/types.ts';
import { workspacePolling } from '../../config/workspace.js';
import { createPagePolling } from '../../shared/pagePolling.ts';
import type { Report } from './useMonitoring.ts';

export type UnavailableGroup = Report['unavailableGroups'][number];
export type AccessAction = 'access_check' | 'reassign';

export function accessRowKey(row: UnavailableGroup) {
  return JSON.stringify([row.accountName, row.userId, row.chatId, row.revision, row.replacementAccount, row.canReassign]);
}

function allows(row: UnavailableGroup, action: AccessAction) {
  return action === 'reassign' ? row.canReassign && !!row.replacementAccount : row.canCheck;
}

export function useUnavailableGroups() {
  const api = useCaptureApi();
  const filter = ref<UnavailableFilter>('all');
  const search = ref('');
  const offset = ref(0);
  const page = shallowRef<Report>();
  const busy = ref(false);
  const error = ref('');
  const notice = ref('');
  let active = true;
  const query = shallowRef({ unavailableFilter: filter.value, search: '' });
  const stale = computed(() => query.value.search !== search.value.trim() || query.value.unavailableFilter !== filter.value);

  async function load(next = offset.value): Promise<void> {
    const requested = query.value;
    const result = await api.listMonitoring({ ...requested, offset: next });
    if (!active || requested !== query.value) return;
    if (!result.accessRegistry) {
      page.value = undefined;
      throw new Error('Для просмотра недоступных групп обновите Spektr Server.');
    }
    if (next && !result.unavailableGroups.length) return load(0);
    page.value = result;
    offset.value = next;
    error.value = '';
  }

  const poll = createPagePolling(load, cause => { error.value = cause.message; }, workspacePolling.participationIntervalMs);
  onScopeDispose(() => { active = false; poll.stop(); });

  function refresh(next = 0) {
    if (busy.value) return;
    busy.value = true;
    notice.value = '';
    query.value = { unavailableFilter: filter.value, search: search.value.trim() };
    page.value = undefined;
    error.value = '';
    offset.value = next;
    void poll.refresh(() => load(next)).finally(() => { busy.value = false; });
  }

  watch([search, filter, busy], ([term, status, pending], _, cleanup) => {
    if (pending || !stale.value) return;
    const delay = query.value.unavailableFilter === status && term.trim() ? workspacePolling.searchDelayMs : 0;
    const timer = setTimeout(() => refresh(), delay);
    cleanup(() => clearTimeout(timer));
  });

  function command(row: UnavailableGroup, action: AccessAction) {
    if (busy.value || stale.value || error.value || !page.value?.unavailableGroups.includes(row) || !allows(row, action)) return;
    const { accountName, userId, chatId, revision } = row;
    const key = accessRowKey(row);
    busy.value = true;
    notice.value = '';
    void poll.refresh(async () => {
      // A background poll already in flight completes before this callback.
      if (error.value) return;
      if (stale.value || !page.value?.unavailableGroups.some(item => accessRowKey(item) === key && allows(item, action))) {
        notice.value = 'Данные изменились. Проверьте группу ещё раз.';
        return;
      }
      await api.controlSource({ accountName, userId, chatId, revision, action });
      if (!active) return;
      notice.value = action === 'access_check' ? 'Проверка доступа запрошена.' : 'Сессия переназначена.';
      if (!stale.value) await load();
    }).finally(() => { busy.value = false; });
  }

  refresh();
  return { page, offset, filter, search, busy, stale, error, notice, refresh, command };
}
