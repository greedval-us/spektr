import type { Ref } from 'vue';
import type { MembershipQuery } from '../../api/types.ts';
import type { useSessionTargetsStore } from './stores/sessionTargets.ts';
import { computed, ref, shallowRef, watch } from 'vue';
import { membershipKinds } from '../../../shared/config/capture.js';
import { workspacePolling } from '../../config/workspace.js';
import { membershipTabs, type MembershipTab } from '../../resources/navigation.ts';
import { pageCursors, type PageDirection } from '../../shared/cursorPagination.ts';
import { useGroupPageSize } from '../../shared/useGroupPageSize.ts';

export type Category = MembershipTab;
export type MembershipFilter = NonNullable<MembershipQuery['kind'] | MembershipQuery['capture']>;
export type TargetStore = ReturnType<typeof useSessionTargetsStore>;

export function useSessionTargetQuery(accountName: () => string, store: TargetStore, overviewVisible: Readonly<Ref<boolean>>,
  category: Ref<Category> = shallowRef<Category>(membershipTabs.joined.id)) {
  const search = ref('');
  const query = ref('');
  const filter = ref<MembershipFilter>('');
  const filters = computed(() => ({
    search: query.value,
    ...(filter.value === membershipKinds.group || filter.value === membershipKinds.channel ? { kind: filter.value } : { capture: filter.value }),
  }));
  watch(search, (value, _, onCleanup) => {
    if (!value.trim()) {
      query.value = '';
      return;
    }
    const timer = setTimeout(() => { query.value = value.trim(); }, workspacePolling.searchDelayMs);
    onCleanup(() => clearTimeout(timer));
  });

  const viewportSize = useGroupPageSize();
  const listSize = ref(viewportSize.value);
  const cursors = shallowRef(['']);
  const beforeId = computed(() => cursors.value.at(-1) ?? '');
  const pageNumber = computed(() => cursors.value.length);

  function firstPage() {
    cursors.value = [''];
  }

  function navigate(direction: PageDirection) {
    cursors.value = pageCursors(cursors.value, direction, store.page?.nextBeforeId);
  }

  watch([viewportSize, overviewVisible], ([size, visible]) => {
    if (visible) listSize.value = size;
  });
  watch([category, listSize, filters, accountName], firstPage);
  return { category, search, filter, filters, listSize, beforeId, pageNumber, navigate, firstPage };
}
