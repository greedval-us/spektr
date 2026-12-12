import { useMatchesApi } from '../../../api/desktop.ts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import type { MatchesApi, MatchPage, MatchPageQuery, Observation } from '../../../api/types.ts';
import { matchFeed } from '../../../config/workspace.js';
import { pageCursors, type PageDirection } from '../../../shared/cursorPagination.ts';
import { useMatchViews } from './matchViews.ts';

export type MatchFilters = Required<Omit<MatchPageQuery, 'beforeId' | 'limit' | 'knownCollectionsVersion'>>;
const initialFilters: MatchFilters = Object.freeze({ search: '', kind: '', collection: '', minPriority: '' });

function applyViews(rows: Observation[], acknowledged: ReadonlySet<string>) {
  return rows.map(item => acknowledged.has(item.id) ? { ...item, viewed: true } : item);
}

function sameFields<T extends object>(left: T, right: T, except?: keyof T): boolean {
  for (const key in left) if (key !== except && left[key] !== right[key]) return false;
  for (const key in right) if (!(key in left)) return false;
  return true;
}

// The bridge clones every reply. Keep unchanged props stable across polls, but still
// publish a fresh array so visibility tracking can retry an unacknowledged view.
function reconcile(rows: Observation[], previous: Observation[]) {
  const byId = new Map(previous.map(item => [item.id, item]));
  return rows.map(item => {
    const old = byId.get(item.id);
    if (!old || old === item || !sameFields(item, old, 'reasons')) return item;
    if (item.reasons === old.reasons) return old;
    if (item.reasons?.length !== old.reasons?.length) return item;
    return item.reasons.every((reason, index) => {
      const prior = old.reasons[index];
      return prior && sameFields(reason, prior);
    }) ? old : item;
  });
}

export const useMatchesStore = defineStore('matches', () => {
  const api = useMatchesApi();
  const filters = shallowRef(initialFilters);
  const items = shallowRef<Observation[]>([]);
  const collections = shallowRef<string[]>([]);
  let collectionsVersion: string | undefined = '';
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
    collections.value = [];
    collectionsVersion = '';
    clearPage();
  }

  function applyDirectory(page: MatchPage) {
    if (page.collections === null) return;
    const names = page.collections;
    collectionsVersion = page.collectionsVersion;
    // Legacy servers return a full snapshot even when nothing has changed.
    if (collectionsVersion || collections.value.length !== names.length ||
        names.some((name, index) => collections.value[index] !== name)) collections.value = names;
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
        ...(collectionsVersion === undefined ? {} : { knownCollectionsVersion: collectionsVersion }),
      }));
      const result = await reading;
      if (id !== requestId) return;
      items.value = reconcile(applyViews(result.items, acknowledged), items.value);
      applyDirectory(result);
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

  return { filters, items, collections, nextBeforeId, pageNumber, loaded, loading,
    unreadCount: views.unreadCount, readUnreadCount: views.readUnreadCount, readPage, markVisible, setFilters, reset };
});
