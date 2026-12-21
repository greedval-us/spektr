import { computed, shallowReactive, watch } from 'vue';
import type { MatchesApi } from '../../../api/types.ts';
import { matchFeed } from '../../../config/workspace.js';
import { defaults } from '../review.ts';
import type { MatchFilters } from './matchPage.ts';

function countQuery(filters: MatchFilters) {
  const { search, kind, collection, minPriority } = filters;
  const review = { ...defaults, ...filters.review };
  if (!search.trim() && !kind && !collection && !minPriority && !Object.values(review).some(Boolean)) return null;
  return { search: search.trim(), kind, collection, minPriority, review };
}

export function useTabUnread(api: Pick<MatchesApi, 'getFilteredMatchUnreadCount'>,
  tabs: () => readonly { filters: MatchFilters }[], globalCount: () => string | null) {
  const queries = computed(() => {
    const result = new Map<string, NonNullable<ReturnType<typeof countQuery>>>();
    for (const tab of tabs()) {
      const query = countQuery(tab.filters);
      if (query) result.set(JSON.stringify(query), query);
    }
    return result;
  });
  const counts = shallowReactive(new Map<string, string>());
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let queued = false;

  function count(filters: MatchFilters) {
    const query = countQuery(filters);
    return query ? counts.get(JSON.stringify(query)) ?? null : globalCount();
  }

  // Serialize requests across tabs, coalescing refreshes while a count is in flight.
  async function refresh() {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      do {
        queued = false;
        const owner = revision;
        for (const [key, query] of queries.value) {
          if (owner !== revision) break;
          if (!queries.value.has(key)) continue;
          try {
            const result = await api.getFilteredMatchUnreadCount(query);
            if (owner === revision && queries.value.has(key)) counts.set(key, result.count);
          } catch {
            // One failed request must not prevent updates for the remaining tabs.
            if (owner === revision) counts.delete(key);
          }
        }
      } while (queued);
    } finally {
      running = false;
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), matchFeed.searchDelayMs);
  }

  function invalidate() {
    ++revision;
    if (queries.value.size) schedule();
  }

  function start() {
    const stop = watch(queries, current => {
      for (const key of counts.keys()) if (!current.has(key)) counts.delete(key);
      if ([...current.keys()].some(key => !counts.has(key))) schedule();
    });
    return () => {
      stop();
      clearTimeout(timer);
      ++revision;
      queued = false;
      counts.clear();
    };
  }

  return { count, refresh, invalidate, start };
}
