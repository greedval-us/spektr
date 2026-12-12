import { computed, ref, shallowRef, watch } from 'vue';
import { membershipKinds } from '../../shared/config/capture.js';
import { workspacePolling } from '../config/workspace.js';
import { pageCursors } from '../stores/cursorPagination.js';
import { useGroupPageSize } from './useGroupPageSize.js';

export function useSessionTargetQuery(accountName, store, overviewVisible, category = shallowRef('joined')) {
  const search = ref('');
  const query = ref('');
  const filter = ref('');
  const filters = computed(() => ({
    search: query.value,
    ...(Object.values(membershipKinds).includes(filter.value) ? { kind: filter.value } : { capture: filter.value }),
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

  function firstPage() {
    cursors.value = [''];
  }

  function navigate(direction) {
    cursors.value = pageCursors(cursors.value, direction, store.page?.nextBeforeId);
  }

  watch([viewportSize, overviewVisible], ([size, visible]) => {
    if (visible) listSize.value = size;
  });
  watch([category, listSize, filters, accountName], firstPage);
  return { category, search, filter, filters, listSize, beforeId, pageNumber, navigate, firstPage };
}
