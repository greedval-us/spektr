import { computed, ref, shallowRef, watch } from 'vue';
import { pageCursors } from '../stores/cursorPagination.js';
import { createPagePolling } from './pagePolling.js';
import { useGroupPageSize } from './useGroupPageSize.js';
import { workspacePolling } from '../config/workspace.js';

export function useSessionTargetPages(accountName, store, onSynced) {
  const category = ref('joined');
  const search = ref('');
  const query = ref('');
  const filter = ref('');
  const filters = computed(() => ({
    search: query.value,
    ...(['group', 'channel'].includes(filter.value) ? { kind: filter.value } : { capture: filter.value }),
  }));
  watch(search, (value, _, onCleanup) => {
    const timer = setTimeout(() => { query.value = value.trim(); }, workspacePolling.searchDelayMs);
    onCleanup(() => clearTimeout(timer));
  });
  const viewportSize = useGroupPageSize();
  const listSize = ref(viewportSize.value);
  const cursors = shallowRef(['']);
  const beforeId = computed(() => cursors.value.at(-1));
  const pageNumber = computed(() => cursors.value.length);
  const error = ref('');
  const loading = ref(false);
  let refreshCurrent;
  let reloadCurrent;
  let lastSyncedAt;

  function selectCategory(value) {
    if (value === category.value) return;
    cursors.value = [''];
    category.value = value;
  }

  function navigate(direction) {
    cursors.value = pageCursors(cursors.value, direction, store.page?.nextBeforeId);
  }

  watch([viewportSize, () => store.selectedChat], ([size, chat]) => {
    if (!chat) listSize.value = size;
  });
  watch([listSize, filters, accountName], () => { cursors.value = ['']; });

  watch([accountName, category, beforeId, listSize, filters], ([account, kind, cursor, limit, criteria], _, onCleanup) => {
    const pageScope = store.reset();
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
        if (cursor && !store.selectedChat && !(page.memberships ?? page.targets).length) cursors.value = [''];
      } finally {
        if (active) loading.value = false;
      }
    }

    const polling = createPagePolling(load, cause => { error.value = cause.message; });
    refreshCurrent = () => polling.refresh(() => load(true));
    reloadCurrent = () => polling.refresh();
    onCleanup(() => {
      active = false;
      polling.stop();
      store.reset(pageScope);
    });
    polling.refresh();
  }, { immediate: true });

  return { category, pageNumber, loading, error, search, filter, selectCategory, navigate,
    refreshPage: () => refreshCurrent(), reloadPage: () => reloadCurrent() };
}
