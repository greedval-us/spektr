import { computed, shallowRef, proxyRefs } from 'vue';
import type { MatchesApi, MatchPageQuery, Observation } from '../../../api/types.ts';
import { matchFeed } from '../../../config/workspace.js';
import { useCollectionDirectory } from '../../../shared/collectionDirectory.ts';
import { reconcileRows, sameFields } from '../../../shared/reconcileRows.ts';
import { pageCursors, type PageDirection } from '../../../shared/cursorPagination.ts';

export type MatchFilters = Pick<MatchPageQuery, 'review' | 'sortBy' | 'ascending' | 'unreadOnly'> &
  Required<Pick<MatchPageQuery, 'search' | 'kind' | 'collection' | 'minPriority'>>;
const initialFilters: MatchFilters = Object.freeze({ search: '', kind: '', collection: '', minPriority: '' });

function applyViews(rows: Observation[], changes: ReadonlyMap<string, boolean>, unreadOnly = false) {
  const updated = changes.size ? rows.map(item => {
    const viewed = changes.get(item.id);
    return viewed === undefined || viewed === item.viewed ? item : { ...item, viewed };
  }) : rows;
  return unreadOnly ? updated.filter(item => !item.viewed) : updated;
}

function sameOptionalFields<T extends object>(left: T | null, right: T | null, except?: keyof T) {
  return left === right || !!left && !!right && sameFields(left, right, except);
}

function sameObservation(item: Observation, old: Observation) {
  const { author, review, ...fields } = item;
  const { author: oldAuthor, review: oldReview, ...previous } = old;
  if (!sameFields(fields, previous, 'reasons') || !sameOptionalFields(author, oldAuthor) ||
      !sameOptionalFields(review, oldReview, 'entry') ||
      !sameOptionalFields(review?.entry ?? null, oldReview?.entry ?? null)) return false;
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
  let viewedDuringRead: Map<string, boolean> | undefined;
  function acknowledge(ids: ReadonlySet<string>, viewed: boolean) {
    const changes = new Map<string, boolean>();
    for (const id of ids) {
      viewedDuringRead?.set(id, viewed);
      changes.set(id, viewed);
    }
    if (!items.value.some(item => item.viewed !== viewed && ids.has(item.id))) return;
    items.value = applyViews(items.value, changes, filters.value.unreadOnly);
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
    const acknowledged = new Map<string, boolean>();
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
