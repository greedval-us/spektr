import { useMatchesApi } from '../../../api/desktop.ts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import type { MatchesApi, MatchPageQuery, Observation } from '../../../api/types.ts';
import { matchFeed } from '../../../config/workspace.js';
import { useCollectionDirectory } from '../../../shared/collectionDirectory.ts';
import { reconcileRows, sameFields } from '../../../shared/reconcileRows.ts';
import { pageCursors, type PageDirection } from '../../../shared/cursorPagination.ts';
import { useMatchViews } from './matchViews.ts';

export type MatchFilters = Pick<MatchPageQuery, 'review' | 'sortBy' | 'ascending'> &
  Required<Omit<MatchPageQuery, 'review' | 'sortBy' | 'ascending' | 'beforeId' | 'limit' | 'knownCollectionsVersion'>>;
const initialFilters: MatchFilters = Object.freeze({ search: '', kind: '', collection: '', minPriority: '' });

function applyViews(rows: Observation[], acknowledged: ReadonlySet<string>) {
  return rows.map(item => acknowledged.has(item.id) ? { ...item, viewed: true } : item);
}

function sameObservation(item: Observation, old: Observation) {
  if (!sameFields(item, old, 'reasons')) return false;
  if (item.reasons === old.reasons) return true;
  return item.reasons?.length === old.reasons?.length && item.reasons.every((reason, index) => {
    const prior = old.reasons[index];
    return prior && sameFields(reason, prior);
  });
}

export const useMatchesStore = defineStore('matches', () => {
  const api = useMatchesApi();
  const filters = shallowRef(initialFilters);
  const items = shallowRef<Observation[]>([]);
  const directory = useCollectionDirectory<string>();
  const cursors = shallowRef(['']);
  const nextBeforeId = shallowRef('');
  const loaded = shallowRef(false);
  const loading = shallowRef(false);
  const pageNumber = computed(() => cursors.value.length);
  let requestId = 0;
  let activeRead: ReturnType<MatchesApi['listMatches']> | undefined;
  let viewedDuringRead: Set<string> | undefined;
  const views = useMatchViews(acknowledged => {
    for (const id of acknowledged) viewedDuringRead?.add(id);
    items.value = applyViews(items.value, acknowledged);
  });

  function clearPage() {
    ++requestId;
    viewedDuringRead = undefined;
    items.value = [];
    cursors.value = [''];
    nextBeforeId.value = '';
    loaded.value = loading.value = false;
  }

  function setFilters(changes: Partial<MatchFilters>) {
    views.clearQueued();
    filters.value = { ...filters.value, ...changes };
    clearPage();
  }

  function reset() {
    views.reset();
    activeRead = undefined;
    filters.value = initialFilters;
    directory.reset();
    clearPage();
  }

  function markVisible(ids: string[]) {
    const visible = new Set(ids);
    const unread = items.value.filter(item => item.viewed === false && visible.has(item.id));
    return views.mark(unread.map(item => item.id));
  }

  async function readPage(direction: PageDirection = 'current') {
    const id = ++requestId;
    loading.value = true;
    // Only the latest filter can start a request after the active RPC settles.
    if (activeRead) await activeRead.catch(() => {});
    if (id !== requestId) return;
    // A list response can arrive after a newer successful view acknowledgement.
    const acknowledged = new Set<string>();
    viewedDuringRead = acknowledged;
    const path: string[] = pageCursors(cursors.value, direction, nextBeforeId.value);
    let reading: typeof activeRead;
    try {
      reading = activeRead = Promise.resolve(api.listMatches({
        ...filters.value, beforeId: path.at(-1) ?? '', limit: matchFeed.pageSize,
        ...directory.query(),
      }));
      const result = await reading;
      if (id !== requestId) return;
      items.value = reconcileRows(applyViews(result.items, acknowledged), items.value, item => item.id, sameObservation);
      directory.apply(result);
      nextBeforeId.value = result.nextBeforeId;
      cursors.value = path;
      loaded.value = true;
    } catch (error) {
      if (id === requestId) throw error;
    } finally {
      if (activeRead === reading) activeRead = undefined;
      if (id === requestId) {
        viewedDuringRead = undefined;
        loading.value = false;
      }
    }
  }

  return { filters, items, collections: directory.collections, nextBeforeId, pageNumber, loaded, loading,
    unreadCount: views.unreadCount, readUnreadCount: views.readUnreadCount, readPage, markVisible, setFilters, reset };
});
