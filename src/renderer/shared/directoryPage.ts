import { computed, shallowRef, watch } from 'vue';
import { telegramPages } from '../../shared/contracts/limits.js';
import { phraseKey } from '../../shared/contracts/text.js';

export interface DirectoryItem { id: string; name: string }

type DirectoryOptions = { selected?: () => string; size?: number };

export function useDirectoryPage<T extends DirectoryItem>(rows: () => readonly T[], options: DirectoryOptions = {}) {
  const { size = telegramPages.defaultSize, selected } = options;
  const search = shallowRef('');
  const page = shallowRef(1);
  const large = computed(() => rows().length > Math.min(size, 6));
  watch(large, enabled => { if (!enabled) search.value = ''; }, { flush: 'sync' });
  const filtered = computed(() => {
    const key = phraseKey(search.value.trim());
    return key && large.value ? rows().filter(item => phraseKey(item.name).includes(key)) : rows();
  });
  const count = computed(() => Math.max(1, Math.ceil(filtered.value.length / size)));
  watch(search, () => { page.value = 1; }, { flush: 'sync' });
  watch(count, pages => { page.value = Math.min(page.value, pages); }, { flush: 'sync' });
  const visible = computed(() => {
    const offset = size * (page.value - 1);
    const slice = filtered.value.slice(offset, offset + size);
    // Keep the current option present even if it is on another page or filtered out.
    const id = selected?.();
    if (id && !slice.some(item => item.id === id)) {
      const current = rows().find(item => item.id === id);
      if (current) slice.unshift(current);
    }
    return slice;
  });

  function navigate(direction: string) {
    page.value = Math.min(count.value, Math.max(1, page.value + (direction === 'next' ? 1 : -1)));
  }

  return { visible, page, large, search, navigate, hasNext: computed(() => page.value < count.value) };
}
