import { computed, shallowRef, proxyRefs } from 'vue';
import type { MatchesApi, MatchPageQuery, Observation } from '../../../api/types.ts';
import { matchFeed } from '../../../config/workspace.js';
import { useCollectionDirectory } from '../../../shared/collectionDirectory.ts';
import { reconcileRows, sameFields } from '../../../shared/reconcileRows.ts';
import { pageCursors, type PageDirection } from '../../../shared/cursorPagination.ts';

export type MatchFilters = Pick<MatchPageQuery, 'review' | 'sortBy' | 'ascending' | 'unreadOnly'> &
  Required<Pick<MatchPageQuery, 'search' | 'kind' | 'collection' | 'minPriority'>>;
const initialFilters: MatchFilters = Object.freeze({ search: '', kind: '', collection: '', minPriority: '' });

function applyViews(rows: Observation[], acknowledged: ReadonlySet<string>, unreadOnly = false) {
  if (unreadOnly) return rows.filter(item => !item.viewed && !acknowledged.has(item.id));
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

export type MatchTabSettings = {
  name: string; filters: MatchFilters; pageSize: number; history: string[];
};

export function createMatchPage(api: Pick<MatchesApi, 'listMatches'>, id: number, initial = initialFilters, saved?: MatchTabSettings) {
  const pageSize = shallowRef<number>(saved?.pageSize ?? matchFeed.pageSize);
  const title = shallowRef(saved?.name ?? 'Вкладка ' + id);
  const filters = shallowRef(initial);
  const items = shallowRef<Observation[]>([]);
  const directory = useCollectionDirectory<string>();
  const cursors = shallowRef(saved?.history ?? ['']);
  const nextBeforeId = shallowRef('');
  const loaded = shallowRef(false);
  const loading = shallowRef(false);
  const pageNumber = computed(() => cursors.value.length);
  let requestId = 0;
  let activeRead: ReturnType<MatchesApi['listMatches']> | undefined;
  let viewedDuringRead: Set<string> | undefined;
  function acknowledge(acknowledged: ReadonlySet<string>) {
    for (const id of acknowledged) viewedDuringRead?.add(id);
    items.value = applyViews(items.value, acknowledged, filters.value.unreadOnly);
  }

  function clearPage() {
    ++requestId;
    viewedDuringRead = undefined;
    items.value = [];
    cursors.value = [''];
    nextBeforeId.value = '';
    loaded.value = loading.value = false;
  }

  function setFilters(changes: Partial<MatchFilters>) {
    filters.value = { ...filters.value, ...changes };
    clearPage();
  }

  function resize(size: number) {
    if (size === pageSize.value || !matchFeed.sizes.includes(size)) return;
    pageSize.value = size;
    clearPage();
  }

  async function readPage(direction: PageDirection = 'current'): Promise<void> {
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
        ...filters.value, beforeId: path.at(-1) ?? '', limit: pageSize.value,
        ...directory.query(),
      }));
      const result = await reading;
      if (id !== requestId) return;
      if (filters.value.unreadOnly && !result.items.length && path.length > 1 && !result.nextBeforeId) {
        cursors.value = [''];
        return readPage();
      }
      items.value = reconcileRows(applyViews(result.items, acknowledged, filters.value.unreadOnly), items.value, item => item.id, sameObservation);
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

  function settings(): MatchTabSettings {
    return { name: title.value, filters: filters.value, pageSize: pageSize.value, history: cursors.value };
  }

  return proxyRefs({ settings, id, title, filters, pageSize, items, collections: directory.collections, nextBeforeId,
    pageNumber, loaded, loading, readPage, setFilters, resize, acknowledge, dispose: clearPage });
}
