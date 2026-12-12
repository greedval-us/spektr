// @ts-check
import { useSessionsApi } from '../../api/desktop.ts';
import { onScopeDispose, shallowReactive, shallowRef, watch } from 'vue';
import { sessionJournalPageSize } from '../../config/workspace.js';
import { describeSessionError, journalDateTime, journalText } from '../../resources/sessionErrors.js';
import { JournalWindow } from './JournalWindow.ts';

/** @import { SessionErrorEntry } from '../../api/types.ts' */
/** @typedef {ReturnType<typeof formatRow>} Row */

const MAX_TIMER_DELAY_MS = 2 ** 31 - 1;

/** @param {SessionErrorEntry} entry */
function formatRow(entry) {
  return shallowReactive({
    entry,
    ...describeSessionError(entry, Date.now()),
    occurred: journalDateTime(entry.occurredAt),
    deadline: journalDateTime(entry.retryAt),
    retryAtMs: Date.parse(entry.retryAt),
  });
}

/** @param {() => string} accountName */
export function useSessionErrorJournal(accountName) {
  const api = useSessionsApi();
  const pages = new JournalWindow(formatRow);
  const rows = shallowRef(/** @type {Row[]} */ ([]));
  const nextBeforeId = shallowRef('');
  const hasNewer = shallowRef(false);
  const loading = shallowRef(false);
  const error = shallowRef('');
  let generation = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  function updateDeadlines() {
    clearTimeout(timer);
    const now = Date.now();
    let next = Infinity;
    for (const row of rows.value) {
      if (row.retry.kind !== 'wait') continue;
      if (row.retryAtMs <= now) row.retry = describeSessionError(row.entry, now).retry;
      else next = Math.min(next, row.retryAtMs);
    }
    if (Number.isFinite(next)) timer = setTimeout(updateDeadlines, Math.min(next - now, MAX_TIMER_DELAY_MS));
  }

  function display() {
    const visible = pages.visible;
    rows.value = visible.flatMap(item => item.rows);
    hasNewer.value = pages.hasNewer;
    nextBeforeId.value = visible.at(-1)?.page.nextBeforeId ?? '';
    updateDeadlines();
  }

  /** @param {'refresh' | 'newer' | 'older'} direction */
  async function navigate(direction) {
    if (loading.value) return;
    error.value = '';
    const cached = direction !== 'refresh' && pages.move(direction);
    if (cached) {
      display();
      return cached;
    }
    const beforeId = direction === 'newer' ? pages.newerCursor : direction === 'older' ? nextBeforeId.value : '';
    if (beforeId === undefined || (direction === 'older' && !beforeId)) return;
    const current = generation;
    loading.value = true;
    try {
      const page = await api.listSessionErrors({
        accountName: accountName(), beforeId, limit: sessionJournalPageSize,
      });
      if (generation !== current) return;
      if (direction === 'refresh') pages.clear();
      if (direction === 'newer') pages.prepend(beforeId, page);
      else pages.append(beforeId, page);
      display();
      return page;
    } catch (cause) {
      if (generation === current) error.value = cause instanceof Error && cause.message || journalText.failed;
    } finally {
      if (generation === current) loading.value = false;
    }
  }

  function readPage(append = false) {
    return navigate(append ? 'older' : 'refresh');
  }

  async function showNewer() {
    const page = await navigate('newer');
    return page?.entries.at(-1)?.id;
  }

  watch(accountName, () => {
    ++generation;
    loading.value = false;
    pages.clear();
    display();
    return readPage();
  }, { immediate: true });
  onScopeDispose(() => { ++generation; clearTimeout(timer); });
  return { rows, nextBeforeId, hasNewer, loading, error, readPage, showNewer };
}
