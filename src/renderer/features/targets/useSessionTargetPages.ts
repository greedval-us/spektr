import type { Ref } from 'vue';
import type { Selection } from '../../api/types.ts';
import { computed, shallowRef, watch } from 'vue';
import { createPagePolling } from '../../shared/pagePolling.ts';
import { membershipTabs } from '../../resources/navigation.ts';
import { useSessionTargetQuery, type Category, type TargetStore } from './useSessionTargetQuery.ts';

export function useSessionTargetPages(accountName: () => string, store: TargetStore, onSynced: () => void,
  options: { selection?: Ref<Selection | null>; category?: Ref<Category> } = {}) {
  const overviewVisible = computed(() => !store.selectedChat && !options.selection?.value);
  const { category, search, filter, filters, listSize, beforeId, pageNumber, navigate, firstPage } =
    useSessionTargetQuery(accountName, store, overviewVisible, options.category);
  const request = computed(() => ({
    account: accountName(), kind: category.value, cursor: beforeId.value, limit: listSize.value, criteria: filters.value,
  }));
  const error = shallowRef('');
  const loading = shallowRef(false);
  let refreshCurrent: (() => Promise<void>) | undefined;
  let refreshOnReturn = false;
  let lastSyncedAt: string | undefined;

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
        if (kind === membershipTabs.joined.id && 'memberships' in page && page.syncedAt && lastSyncedAt !== page.syncedAt) {
          lastSyncedAt = page.syncedAt;
          onSynced();
        }
        if (cursor && overviewVisible.value && !('memberships' in page ? page.memberships : page.targets).length) firstPage();
      } finally {
        if (active) loading.value = false;
      }
    }

    function report(cause: Error) {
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
    if (refreshOnReturn) void refreshCurrent();
    else void polling.refresh();
    refreshOnReturn = false;
  }, { immediate: true });

  function refreshPage() {
    if (overviewVisible.value) return refreshCurrent?.();
    refreshOnReturn = true;
  }

  return { category, pageNumber, loading, error, search, filter, navigate, overviewVisible, refreshPage };
}
