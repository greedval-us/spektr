import { computed, shallowRef, watch } from 'vue';
import type { Session } from '../../api/types.ts';
import type { sessionText } from '../../resources/sessions.js';
import type { PageDirection } from '../../shared/cursorPagination.ts';
import { sessionListPageSize as size } from '../../config/workspace.js';

export function useSessionPages(rows: () => readonly Session[]) {
  const search = shallowRef('');
  const filter = shallowRef<keyof typeof sessionText.filters>('all');
  const page = shallowRef(1);
  const counts = computed(() => {
    const list = rows();
    const active = list.reduce((sum, row) => sum + Number(row.connected), 0);
    return { all: list.length, active, inactive: list.length - active };
  });

  const filtered = computed(() => {
    const query = search.value.trim().toLowerCase();
    const status = filter.value;
    if (!query && status === 'all') return rows();
    return rows().filter(row =>
      (status === 'all' || row.connected === (status === 'active')) &&
      (!query || row.accountName.toLowerCase().includes(query)));
  });
  const last = computed(() => Math.max(1, Math.ceil(filtered.value.length / size)));
  const visible = computed(() => filtered.value.slice((page.value - 1) * size, page.value * size));
  const hasNext = computed(() => page.value < last.value);

  // A poll can shrink the last page, but must not reset the operator's filters.
  watch(last, value => { page.value = Math.min(page.value, value); }, { flush: 'sync' });
  watch([filter, search], () => { page.value = 1; }, { flush: 'sync' });

  function navigate(direction: Exclude<PageDirection, 'current'>) {
    page.value = Math.min(last.value, Math.max(1, page.value + (direction === 'next' ? 1 : -1)));
  }

  return { search, filter, counts, page, visible, hasNext, navigate };
}
