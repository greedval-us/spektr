import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { matchesText as text } from '../../resources/matches.js';
import type { PageDirection } from '../../shared/cursorPagination.ts';
import type { MatchFilters, useMatchesStore } from './stores/matches.ts';
import { workspacePolling } from '../../config/workspace.js';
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
    const { sortBy, ascending, review, search } = store.filters;
    const heavy = sortBy || ascending || review?.grouping || search;
    // New arrivals can push the open row off this page and unmount its dialog.
    const poll = () => document.querySelector('dialog:modal') ? undefined : read();
    polling = createPagePolling(poll, cause => { error.value = cause.message || text.loadFailed; },
      heavy ? workspacePolling.unreadIntervalMs : workspacePolling.intervalMs);
    if (delay) debounce = setTimeout(() => refresh(), delay);
    else void refresh();
  }

  function apply(changes: Parameters<typeof store.setFilters>[0], delay = 0) {
    store.setFilters(changes);
    error.value = '';
    startPolling(delay);
  }

  function filter<Key extends keyof MatchFilters>(key: Key, value: MatchFilters[Key], delay = 0) {
    apply({ [key]: value }, delay);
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

  return { error, filter, refresh, apply };
}

export function useBackgroundMatchPages(store: ReturnType<typeof useMatchesStore>) {
  let stopped = false;

  // Poll other pages sequentially to avoid a burst of requests.
  const background = createPagePolling(async () => {
    for (const tab of store.tabs) {
      if (stopped) break;
      if (tab === store.active || tab.loading || !store.tabs.includes(tab)) continue;
      // Activation retries failed reads with foreground error reporting.
      await tab.readPage().catch(() => {});
    }
  }, () => {}, workspacePolling.unreadIntervalMs);
  onMounted(() => void background.refresh());
  onBeforeUnmount(() => { stopped = true; background.stop(); });
}
