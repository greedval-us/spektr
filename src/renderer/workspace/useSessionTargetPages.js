import { computed, shallowRef, watch } from 'vue';
import { createPagePolling } from './pagePolling.js';
import { useSessionTargetQuery } from './useSessionTargetQuery.js';

export function useSessionTargetPages(accountName, store, onSynced, options = {}) {
  const overviewVisible = computed(() => !store.selectedChat && !options.selection?.value);
  const { category, search, filter, filters, listSize, beforeId, pageNumber, navigate, firstPage } =
    useSessionTargetQuery(accountName, store, overviewVisible, options.category);
  const request = computed(() => ({
    account: accountName(), kind: category.value, cursor: beforeId.value, limit: listSize.value, criteria: filters.value,
  }));
  const error = shallowRef('');
  const loading = shallowRef(false);
  let refreshCurrent;
  let refreshOnReturn = false;
  let lastSyncedAt;

  watch([accountName, category], (_, __, onCleanup) => {
    const view = store.reset();
    lastSyncedAt = undefined;
    refreshOnReturn = false;
    onCleanup(() => store.reset(view));
  }, { immediate: true });

  watch([request, overviewVisible], ([query, visible], [previous], onCleanup) => {
    // Keep the rows and the focused button across a card or editor visit. A search
    // already submitted by the operator still gets one result, even behind a card.
    if (query !== previous) store.resetPage();
    else if (!visible) return;
    const { account, kind, cursor, limit, criteria } = query;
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
        if (cursor && overviewVisible.value && !(page.memberships ?? page.targets).length) firstPage();
      } finally {
        if (active) loading.value = false;
      }
    }

    function report(cause) {
      if (active) error.value = cause.message;
    }

    const polling = visible ? createPagePolling(load, report) : null;
    onCleanup(() => {
      active = false;
      loading.value = false;
      refreshCurrent = undefined;
      polling?.stop();
    });
    if (!polling) return load().catch(report);
    refreshCurrent = () => polling.refresh(() => load(true));
    if (refreshOnReturn) refreshCurrent();
    else polling.refresh();
    refreshOnReturn = false;
  }, { immediate: true });

  function refreshPage() {
    if (overviewVisible.value) return refreshCurrent?.();
    refreshOnReturn = true;
  }

  return { category, pageNumber, loading, error, search, filter, navigate, overviewVisible, refreshPage };
}
