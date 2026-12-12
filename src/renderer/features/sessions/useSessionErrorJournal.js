// @ts-check
import { useSessionsApi } from '../../api/desktop.ts';
import { onScopeDispose, shallowReactive, shallowRef, watch } from 'vue';
import { sessionJournalPageSize, sessionJournalWindowPages } from '../../config/workspace.js';
import { describeSessionError, journalDateTime, journalText } from '../../resources/sessionErrors.js';

/** @import { SessionErrorEntry, SessionsApi } from '../../api/types.ts' */
/** @typedef {Awaited<ReturnType<SessionsApi['listSessionErrors']>>} JournalPage */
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
  /** @type {Array<{ page: JournalPage, rows: Row[] }>} */
  const pages = [];
  const rows = shallowRef(/** @type {Row[]} */ ([]));
  const nextBeforeId = shallowRef('');
  const hasNewer = shallowRef(false);
  const loading = shallowRef(false);
  const error = shallowRef('');
  let first = 0;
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

  // Keep the original pages for backwards navigation. Only the visible window
  // participates in rendering and deadline updates.
  function display(start = 0) {
    first = start;
    const visible = pages.slice(first, first + sessionJournalWindowPages);
    rows.value = visible.flatMap(item => item.rows);
    hasNewer.value = first > 0;
    nextBeforeId.value = visible.at(-1)?.page.nextBeforeId ?? '';
    updateDeadlines();
  }

  function showNewer() {
    if (!first || loading.value) return;
    error.value = '';
    display(first - 1);
    return pages[first]?.page.entries.at(-1)?.id;
  }

  async function readPage(append = false) {
    if (loading.value || (append && !nextBeforeId.value)) return;
    error.value = '';
    const cached = append && pages[first + sessionJournalWindowPages];
    if (cached) {
      display(first + 1);
      return cached.page;
    }
    const current = generation;
    loading.value = true;
    try {
      const page = await api.listSessionErrors({
        accountName: accountName(), beforeId: append ? nextBeforeId.value : '', limit: sessionJournalPageSize,
      });
      if (generation !== current) return;
      if (!append) pages.length = 0;
      const previous = pages.at(-1);
      if (previous && !page.entries.length) previous.page = { ...previous.page, nextBeforeId: '' };
      else pages.push({ page, rows: page.entries.map(formatRow) });
      display(Math.max(0, pages.length - sessionJournalWindowPages));
      return page;
    } catch (cause) {
      if (generation === current) error.value = cause instanceof Error && cause.message || journalText.failed;
    } finally {
      if (generation === current) loading.value = false;
    }
  }

  watch(accountName, () => {
    ++generation;
    loading.value = false;
    pages.length = 0;
    display();
    readPage();
  }, { immediate: true });
  onScopeDispose(() => { ++generation; clearTimeout(timer); });
  return { rows, nextBeforeId, hasNewer, loading, error, readPage, showNewer };
}
