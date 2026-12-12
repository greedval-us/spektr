import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { matchesText as text } from '../../resources/matches.js';
import type { PageDirection } from '../../shared/cursorPagination.ts';
import type { MatchFilters, useMatchesStore } from './stores/matches.ts';
import { createPagePolling } from '../../shared/pagePolling.ts';

export function useMatchPages(store: ReturnType<typeof useMatchesStore>) {
  const error = shallowRef('');
  let polling: ReturnType<typeof createPagePolling>;
  let debounce: ReturnType<typeof setTimeout> | undefined;

  async function read(direction: PageDirection = 'current') {
    const owner = polling;
    await store.readPage(direction);
    if (owner === polling) error.value = '';
  }

  function startPolling(delay = 0) {
    clearTimeout(debounce);
    polling?.stop();
    polling = createPagePolling(() => read(), cause => { error.value = cause.message || text.loadFailed; });
    if (delay) debounce = setTimeout(() => polling.refresh(), delay);
    else void polling.refresh();
  }

  function filter<Key extends keyof MatchFilters>(key: Key, value: MatchFilters[Key], delay = 0) {
    store.setFilters({ [key]: value });
    error.value = '';
    startPolling(delay);
  }

  function refresh(direction: PageDirection = 'current') {
    clearTimeout(debounce);
    return polling.refresh(() => read(direction));
  }

  onMounted(() => startPolling());
  onBeforeUnmount(() => {
    clearTimeout(debounce);
    polling?.stop();
  });

  return { error, filter, refresh };
}
