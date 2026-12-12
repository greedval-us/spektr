import { useMatchesApi } from '../api/desktop.ts';
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { matchFeed } from '../config/workspace.js';
import { pageCursors } from './cursorPagination.js';
import { useMatchViews } from './matchViews.js';

const initialFilters = Object.freeze({ search: '', kind: '', collection: '', minPriority: '' });

function applyViews(rows, acknowledged) {
  return rows.map(item => acknowledged.has(item.id) ? { ...item, viewed: true } : item);
}

export const useMatchesStore = defineStore('matches', () => {
  const api = useMatchesApi();
  const filters = shallowRef(initialFilters);
  const items = shallowRef([]);
  const collections = shallowRef([]);
  const cursors = shallowRef(['']);
  const nextBeforeId = ref('');
  const loaded = ref(false);
  const loading = ref(false);
  const pageNumber = computed(() => cursors.value.length);
  let requestId = 0;
  let viewedDuringRead;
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

  function setFilters(changes) {
    views.clearQueued();
    filters.value = { ...filters.value, ...changes };
    clearPage();
  }

  function reset() {
    views.reset();
    filters.value = initialFilters;
    collections.value = [];
    clearPage();
  }

  function markVisible(ids) {
    const visible = new Set(ids);
    const unread = items.value.filter(item => item.viewed === false && visible.has(item.id));
    return views.mark(unread.map(item => item.id));
  }

  async function readPage(direction = 'current') {
    const id = ++requestId;
    // A list response can arrive after a newer successful view acknowledgement.
    const acknowledged = new Set();
    viewedDuringRead = acknowledged;
    const path = pageCursors(cursors.value, direction, nextBeforeId.value);
    loading.value = true;
    try {
      const result = await api.listMatches({
        ...filters.value, beforeId: path.at(-1), limit: matchFeed.pageSize,
      });
      if (id !== requestId) return;
      items.value = applyViews(result.items, acknowledged);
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

  return { filters, items, collections, nextBeforeId, pageNumber, loaded, loading,
    unreadCount: views.unreadCount, readUnreadCount: views.readUnreadCount, readPage, markVisible, setFilters, reset };
});
