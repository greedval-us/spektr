import { ref, watch } from 'vue';
import { createPagePolling } from './pagePolling.js';
import { useSessionTargetQuery } from './useSessionTargetQuery.js';

export function useSessionTargetPages(accountName, store, onSynced) {
  const { category, search, filter, filters, listSize, beforeId, pageNumber, navigate, firstPage } =
    useSessionTargetQuery(accountName, store);
  const error = ref('');
  const loading = ref(false);
  let polling;
  let refreshCurrent;
  let lastSyncedAt;

  watch([accountName, category], (_, __, onCleanup) => {
    const view = store.reset();
    lastSyncedAt = undefined;
    onCleanup(() => store.reset(view));
  }, { immediate: true });

  watch([accountName, category, beforeId, listSize, filters], ([account, kind, cursor, limit, criteria], _, onCleanup) => {
    store.resetPage();
    error.value = '';
    let active = true;

    async function load(refresh = false) {
      loading.value = true;
      try {
        const page = await store.load(account, kind, cursor, refresh, limit, criteria);
        if (!active || !page) return;
        error.value = '';
        if (kind === 'joined' && page.syncedAt && lastSyncedAt !== page.syncedAt) {
          lastSyncedAt = page.syncedAt;
          onSynced();
        }
        if (cursor && !store.selectedChat && !(page.memberships ?? page.targets).length) firstPage();
      } finally {
        if (active) loading.value = false;
      }
    }

    polling = createPagePolling(load, cause => { error.value = cause.message; });
    refreshCurrent = () => polling.refresh(() => load(true));
    onCleanup(() => {
      active = false;
      polling.stop();
    });
    polling.refresh();
  }, { immediate: true });

  return { category, pageNumber, loading, error, search, filter, navigate,
    refreshPage: () => refreshCurrent(), reloadPage: () => polling.refresh() };
}
