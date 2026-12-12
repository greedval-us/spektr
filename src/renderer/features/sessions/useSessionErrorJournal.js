import { useSessionsApi } from '../../api/desktop.ts';
import { computed, onScopeDispose, ref, shallowRef, watch, watchEffect } from 'vue';
import { sessionJournalPageSize } from '../../config/workspace.js';
import { describeSessionError, journalDateTime, journalText } from '../../resources/sessionErrors.js';

const MAX_TIMER_DELAY_MS = 2 ** 31 - 1;

export function useSessionErrorJournal(accountName) {
  const api = useSessionsApi();
  const entries = shallowRef([]);
  const nextBeforeId = ref('');
  const loading = ref(false);
  const error = ref('');
  const now = ref(Date.now());
  let generation = 0;

  const rows = computed(() => entries.value.map(entry => ({
    entry,
    ...describeSessionError(entry, now.value),
    occurred: journalDateTime(entry.occurredAt),
    deadline: journalDateTime(entry.retryAt),
  })));

  watchEffect(onCleanup => {
    let next = Infinity;
    for (const entry of entries.value) {
      const deadline = Date.parse(entry.retryAt);
      if (deadline > now.value && deadline < next) next = deadline;
    }
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => { now.value = Date.now(); }, Math.min(next - Date.now(), MAX_TIMER_DELAY_MS));
    onCleanup(() => clearTimeout(timer));
  });

  async function readPage(append = false) {
    if (loading.value || (append && !nextBeforeId.value)) return;
    const current = generation;
    loading.value = true;
    error.value = '';
    try {
      const page = await api.listSessionErrors({
        accountName: accountName(), beforeId: append ? nextBeforeId.value : '', limit: sessionJournalPageSize,
      });
      if (generation !== current) return;
      entries.value = append ? [...entries.value, ...page.entries] : page.entries;
      nextBeforeId.value = page.nextBeforeId;
      now.value = Date.now();
      return page;
    } catch (cause) {
      if (generation === current) error.value = cause?.message || journalText.failed;
    } finally {
      if (generation === current) loading.value = false;
    }
  }

  watch(accountName, () => {
    ++generation;
    loading.value = false;
    entries.value = [];
    nextBeforeId.value = '';
    readPage();
  }, { immediate: true });
  onScopeDispose(() => { ++generation; });
  return { rows, nextBeforeId, loading, error, readPage };
}
