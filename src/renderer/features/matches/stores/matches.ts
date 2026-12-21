import { useMatchesApi } from '../../../api/desktop.ts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { createMatchPage, type MatchTabSettings } from './matchPage.ts';
import { useTabUnread } from './tabUnread.ts';
import { defaults } from '../review.ts';
import { MatchViews } from './matchViews.ts';

export type { MatchFilters } from './matchPage.ts';

export const useMatchesStore = defineStore('matches', () => {
  const api = useMatchesApi();
  const storageError = shallowRef('');
  let serial = 1;
  const active = shallowRef(createMatchPage(api, serial));
  const tabs = shallowRef([active.value]);
  const views = new MatchViews(api, (ids, viewed) => {
    for (const tab of tabs.value) {
      tab.acknowledge(ids, viewed);
      // The server must decide whether a restored row belongs in a filtered page.
      if (!viewed && tab.filters.unreadOnly) void tab.readPage().catch(() => {});
    }
    unread.invalidate();
  });

  const unread = useTabUnread(api, () => tabs.value, () => views.unreadCount.value);

  async function refreshCounts() {
    await Promise.all([views.readUnreadCount(), unread.refresh()]);
  }

  function select(id: number) {
    const tab = tabs.value.find(page => page.id === id);
    if (tab) active.value = tab;
  }

  function add() {
    const source = active.value;
    const tab = createMatchPage(api, ++serial, { ...source.filters });
    tab.resize(source.pageSize);
    let number = tabs.value.length + 1;
    while (tabs.value.some(page => page.title === 'Вкладка ' + number)) number++;
    tab.title = 'Вкладка ' + number;
    tabs.value = [...tabs.value, tab];
    active.value = tab;
  }

  function openSender(senderId: string, name: string) {
    const tab = createMatchPage(api, ++serial);
    tab.resize(active.value.pageSize);
    tab.setFilters({ review: { ...defaults, senderId } });
    tab.title = Array.from(name || senderId).slice(0, 40).join('');
    tabs.value = [...tabs.value, tab];
    active.value = tab;
  }

  function close(id: number) {
    const index = tabs.value.findIndex(page => page.id === id);
    if (index < 0 || tabs.value.length === 1) return;
    tabs.value[index]?.dispose();
    tabs.value = tabs.value.filter(page => page.id !== id);
    if (active.value.id === id) active.value = tabs.value[Math.min(index, tabs.value.length - 1)]!;
  }

  function reset() {
    storageError.value = '';
    views.reset();
    for (const tab of tabs.value) tab.dispose();
    active.value = createMatchPage(api, ++serial);
    active.value.title = 'Вкладка 1';
    tabs.value = [active.value];
  }

  function restore(settings: MatchTabSettings[], selected: number) {
    const pages = settings.map(tab => createMatchPage(api, ++serial, tab.filters, tab));
    const current = pages[selected] ?? pages[0];
    if (!current) return;
    for (const tab of tabs.value) tab.dispose();
    tabs.value = pages;
    active.value = current;
  }

  function setRead(id: string, viewed: boolean) {
    if (!active.value.items.some(item => item.id === id && item.viewed !== viewed)) return false;
    return views.setRead(id, viewed);
  }

  async function markAllViewed() {
    const filters = active.value.filters;
    if (!await views.markAll({ ...filters, review: filters.review ?? { ...defaults } })) return;
    unread.invalidate();
    void views.readUnreadCount().catch(() => {});
    // Only the server knows which rows on overlapping tabs matched every filter.
    for (const tab of tabs.value) {
      void tab.readPage().catch(() => {
        if (active.value === tab) views.error.value = 'Отметки сохранены. Обновите ленту, чтобы увидеть изменения.';
      });
    }
  }

  return { storageError, active, tabs, select, add, openSender, close, reset, restore, setRead, markAllViewed,
    isMarking: (id: string) => views.isMarking(id), readBusy: computed(() => views.busy), readError: views.error,
    tabCount: unread.count, startTabCounts: unread.start, refreshCounts, invalidateTabCounts: unread.invalidate,
    unreadCount: views.unreadCount, readUnreadCount: () => views.readUnreadCount(),
    filters: computed(() => active.value.filters), items: computed(() => active.value.items),
    collections: computed(() => active.value.collections), pageNumber: computed(() => active.value.pageNumber),
    nextBeforeId: computed(() => active.value.nextBeforeId), loading: computed(() => active.value.loading),
    loaded: computed(() => active.value.loaded),
    readPage: (direction?: Parameters<typeof active.value.readPage>[0]) => active.value.readPage(direction),
    setFilters: (changes: Parameters<typeof active.value.setFilters>[0]) => active.value.setFilters(changes),
  };
});
