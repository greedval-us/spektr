import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick } from 'vue';
import { sessionJournalCachedPages, sessionJournalPageSize, sessionJournalWindowPages } from '../src/renderer/config/workspace.js';
import { useSessionErrorJournal } from '../src/renderer/features/sessions/useSessionErrorJournal.js';

function setup(t, listSessionErrors) {
  const scope = effectScope();
  globalThis.window = { spektrTelegram: { listSessionErrors } };
  t.after(() => { scope.stop(); delete globalThis.window; });
  return scope.run(() => useSessionErrorJournal(() => 'reader'));
}

const entry = id => ({ id: String(id), occurredAt: '2026-03-01T12:00:00Z', reason: 'TIMEOUT', retryAt: '' });

test('journal reuses formatted rows, bounds the DOM window and returns focus targets in both directions', async t => {
  const size = sessionJournalPageSize;
  const limit = size * sessionJournalWindowPages;
  const total = limit + 2 * size;
  let reads = 0;
  const journal = setup(t, async ({ beforeId }) => {
    reads++;
    const last = beforeId ? Number(beforeId) - 1 : total;
    const entries = Array.from({ length: size }, (_, i) => entry(last - i));
    return { entries, nextBeforeId: last > size ? entries.at(-1).id : '' };
  });
  await nextTick();
  const initial = journal.rows.value[0];
  await journal.readPage(true);
  assert.equal(journal.rows.value[0], initial);
  while (journal.nextBeforeId.value) {
    await journal.readPage(true);
    assert.ok(journal.rows.value.length <= limit);
  }
  assert.equal(reads, sessionJournalWindowPages + 2);
  assert.equal(journal.rows.value.at(-1).entry.id, '1');
  assert.equal(await journal.showNewer(), String(limit + 1));
  assert.equal(await journal.showNewer(), String(limit + size + 1));
  assert.equal(journal.hasNewer.value, false);
  assert.equal(journal.rows.value[0], initial);
  const older = await journal.readPage(true);
  assert.equal(older.entries[0].id, String(total - limit));
  assert.equal(reads, sessionJournalWindowPages + 2);
  await journal.readPage();
  assert.equal(journal.rows.value.length, size);
  assert.equal(journal.hasNewer.value, false);
  assert.notEqual(journal.rows.value[0], initial);
});

test('a long journal refetches evicted pages by cursor and resets a changed head without duplicate rows', async t => {
  const size = sessionJournalPageSize;
  let newest = size * (sessionJournalCachedPages + 2);
  const requests = [];
  const journal = setup(t, async ({ beforeId }) => {
    requests.push(beforeId);
    const last = beforeId ? Number(beforeId) - 1 : newest;
    const entries = Array.from({ length: size }, (_, index) => entry(last - index));
    return { entries, nextBeforeId: last > size ? entries.at(-1).id : '' };
  });
  await nextTick();
  while (journal.nextBeforeId.value) await journal.readPage(true);
  assert.equal(journal.rows.value.at(-1).entry.id, '1');
  const secondPageCursor = requests[1];
  newest++;
  while (journal.hasNewer.value) await journal.showNewer();
  assert.deepEqual(requests.slice(-2), [secondPageCursor, '']);
  assert.equal(requests.length, sessionJournalCachedPages + 4);
  assert.equal(journal.rows.value[0].entry.id, String(newest));
  assert.equal(journal.rows.value.length, size);
  await journal.readPage(true);
  assert.equal(new Set(journal.rows.value.map(row => row.entry.id)).size, 2 * size);
});

test('visible deadlines expire without reformatting the original journal timestamps', async t => {
  const now = Date.parse('2026-03-01T12:00:00Z');
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  const journal = setup(t, async () => ({
    entries: [1000, 3000].map(ms => ({ ...entry(ms), retryAt: new Date(now + ms).toISOString() })),
    nextBeforeId: '',
  }));
  await nextTick();
  const occurred = journal.rows.value[0].occurred;
  assert.deepEqual(journal.rows.value.map(row => row.retry.kind), ['wait', 'wait']);
  t.mock.timers.tick(1000);
  assert.deepEqual(journal.rows.value.map(row => row.retry.kind), ['elapsed', 'wait']);
  t.mock.timers.tick(2000);
  assert.deepEqual(journal.rows.value.map(row => row.retry.kind), ['elapsed', 'elapsed']);
  assert.equal(journal.rows.value[0].occurred, occurred);
});

test('an empty last page preserves the visible journal and stops pagination', async t => {
  const journal = setup(t, async ({ beforeId }) => beforeId
    ? { entries: [], nextBeforeId: '' }
    : { entries: [entry(1)], nextBeforeId: '1' });
  await nextTick();
  const row = journal.rows.value[0];
  await journal.readPage(true);
  assert.equal(journal.rows.value[0], row);
  assert.equal(journal.nextBeforeId.value, '');
  assert.equal(journal.hasNewer.value, false);
});
