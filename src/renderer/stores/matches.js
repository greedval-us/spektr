import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { matchFeed } from '../config/workspace.js';

const initialFilters = Object.freeze({ search: '', kind: '', collection: '', minPriority: '' });

export const useMatchesStore = defineStore('matches', () => {
  const filters = shallowRef(initialFilters);
  const items = shallowRef([]);
  const collections = shallowRef([]);
  const cursors = shallowRef(['']);
  const nextBeforeId = ref('');
  const loaded = ref(false);
  const loading = ref(false);
  const unreadCount = ref(null);
  const pageNumber = computed(() => cursors.value.length);
  let requestId = 0;
  let countRevision = 0;
  let pendingMark;
  const queuedViews = new Set();
  let viewedDuringRead;

  function clearPage() {
    ++requestId;
    queuedViews.clear();
    viewedDuringRead = undefined;
    items.value = [];
    cursors.value = [''];
    nextBeforeId.value = '';
    loaded.value = loading.value = false;
  }

  function setFilters(changes) {
    filters.value = { ...filters.value, ...changes };
    clearPage();
  }

  function reset() {
    ++countRevision;
    pendingMark = undefined;
    unreadCount.value = null;
    filters.value = initialFilters;
    collections.value = [];
    clearPage();
  }

  async function readUnreadCount() {
    if (pendingMark) return;
    const revision = ++countRevision;
    const result = await window.spektrTelegram.getMatchUnreadCount();
    if (revision === countRevision) unreadCount.value = result.count;
  }

  async function markVisible(ids) {
    const visible = new Set(ids);
    for (const item of items.value) {
      if (item.viewed === false && visible.has(item.id) && !pendingMark?.has(item.id)) queuedViews.add(item.id);
    }
    if (pendingMark) return;
    while (queuedViews.size) {
      ++countRevision;
      const marked = new Set([...queuedViews].slice(0, matchFeed.pageSize));
      for (const id of marked) queuedViews.delete(id);
      pendingMark = marked;
      try {
        const result = await window.spektrTelegram.markMatchesViewed({ ids: [...marked] });
        if (pendingMark !== marked) return;
        unreadCount.value = result.count;
        for (const id of marked) viewedDuringRead?.add(id);
        items.value = items.value.map(item => marked.has(item.id) ? { ...item, viewed: true } : item);
      } catch {
        // The next feed poll retries visible rows after a transient error.
        if (pendingMark === marked) queuedViews.clear();
        return;
      } finally {
        if (pendingMark === marked) pendingMark = undefined;
      }
    }
  }

  async function readPage(direction = 'current') {
    const id = ++requestId;
    // A list response can arrive after a newer successful view acknowledgement.
    const acknowledged = new Set();
    viewedDuringRead = acknowledged;
    let path = cursors.value;
    if (direction === 'next' && nextBeforeId.value) path = [...path, nextBeforeId.value];
    if (direction === 'previous' && path.length > 1) path = path.slice(0, -1);
    loading.value = true;
    try {
      const result = await window.spektrTelegram.listMatches({
        ...filters.value, beforeId: path.at(-1), limit: matchFeed.pageSize,
      });
      if (id !== requestId) return;
      items.value = result.items.map(item => acknowledged.has(item.id) ? { ...item, viewed: true } : item);
      collections.value = result.collections;
      nextBeforeId.value = result.nextBeforeId;
      cursors.value = path;
      loaded.value = true;
    } catch (error) {
      if (id === requestId) throw error;
    } finally {
      if (id === requestId) {
        viewedDuringRead = undefined;
        loading.value = false;
      }
    }
  }

  return { filters, items, collections, nextBeforeId, pageNumber, loaded, loading, unreadCount,
    readPage, readUnreadCount, markVisible, setFilters, reset };
});
