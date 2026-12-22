import { watch } from 'vue';
import { parseMatchPage } from '../../../shared/contracts/matches.js';
import { matchFeed } from '../../config/workspace.js';
import { restoreFilters, validPreset } from './presets.ts';
import type { MatchTabSettings } from './stores/matchPage.ts';
import type { useMatchesStore } from './stores/matches.ts';

type Store = ReturnType<typeof useMatchesStore>;

function readTab(value: unknown): MatchTabSettings | undefined {
  if (!validPreset(value)) return;
  const { name, filters } = value;
  const { history, pageSize } = value as MatchTabSettings;
  const validHistory = !filters.minPriority && !filters.review?.status && Array.isArray(history) && history[0] === '' &&
    history.every((beforeId, index) => !index || (typeof beforeId === 'string' && beforeId &&
      parseMatchPage({ sortBy: filters.sortBy ?? '', beforeId }).value));
  return { name, filters: restoreFilters(filters), history: validHistory ? history : [''],
    pageSize: matchFeed.sizes.includes(pageSize) ? pageSize : matchFeed.pageSize };
}

function load(key: string, store: Store) {
  const raw = window.localStorage.getItem(key);
  if (!raw) return;
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !('tabs' in data) || !Array.isArray(data.tabs)) return;
  const active = 'selected' in data ? data.selected : 0;
  const tabs: MatchTabSettings[] = [];
  let selected = 0;
  data.tabs.forEach((value: unknown, index: number) => {
    const tab = readTab(value);
    if (!tab) return;
    if (index === active) selected = tabs.length;
    tabs.push(tab);
  });
  store.restore(tabs, selected);
}

export function bindMatchTabs(store: Store, endpoint: string) {
  const key = 'spektr.matchTabs.v1.' + endpoint;
  try {
    load(key, store);
  } catch {
    store.storageError = 'Не удалось восстановить вкладки совпадений.';
  }

  // Track only settings. Polling results and read receipts never reach storage.
  return watch(() => ({
    tabs: store.tabs.map(tab => tab.settings()),
    selected: store.tabs.indexOf(store.active),
  }), state => {
    if (state.selected < 0) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
      store.storageError = '';
    } catch {
      store.storageError = 'Не удалось сохранить вкладки на этом компьютере.';
    }
  }, { flush: 'sync' });
}
