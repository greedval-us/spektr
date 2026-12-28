import assert from 'node:assert/strict';
import test from 'node:test';
import { MatchFilterDraft } from '../src/renderer/features/matches/MatchFilterDraft.ts';
import { defaults } from '../src/renderer/features/matches/review.ts';
import { activeFilters } from '../src/renderer/features/matches/activeFilters.ts';

test('the message filter covers posts as well as messages in chats', () => {
  const [filter] = activeFilters({ kind: 'message', collections: [] });
  assert.equal(filter.label, 'Сообщения и посты');
  assert.deepEqual(filter.clear, { kind: '' });
});

test('quick periods span inclusive UTC days and can be toggled without clearing other filters', () => {
  const draft = new MatchFilterDraft({ search: 'city', collections: ['News'], kind: 'comment' });
  const now = new Date('2027-01-01T01:30:00+03:00');
  draft.togglePeriod(7, now);
  assert.deepEqual(draft.review, { ...defaults, start: '2026-12-25', end: '2026-12-31' });
  draft.togglePeriod(1, now);
  assert.deepEqual(draft.review, { ...defaults, start: '2026-12-31', end: '2026-12-31' });
  draft.togglePeriod(1, now);
  assert.deepEqual(draft.review, defaults);
  draft.togglePeriod(30, new Date('2024-03-01T00:00:00Z'));
  assert.equal(draft.review.start, '2024-02-01');
  assert.equal(draft.basic.search, 'city');
  assert.deepEqual(draft.basic.collections, ['News']);
});

test('clearing a visible criterion keeps the other filters, search, read state and ordering', () => {
  const filters = { search: 'city', unreadOnly: true, sortBy: 'priority', kind: 'comment', collections: ['A', 'B'],
    review: { ...defaults, account: 'desk', favorites: true, senderId: '42' } };
  const items = activeFilters(filters);
  assert.equal(items.length, 5);
  for (const item of items) {
    const updated = { ...filters, ...item.clear };
    assert.deepEqual(activeFilters(updated).map(row => row.key), items.filter(row => row !== item).map(row => row.key));
    assert.equal(updated.search, 'city');
    assert.equal(updated.unreadOnly, true);
    assert.equal(updated.sortBy, 'priority');
  }
  assert.equal(filters.review.favorites, true);
  assert.deepEqual(filters.collections, ['A', 'B']);
});

test('editing and resetting a filter leave the applied query and exported snapshots intact', () => {
  const initial = { search: 'query', kind: 'comment', collections: ['Work'],
    sortBy: 'detectedAt', review: { ...defaults, source: 'original' } };
  const draft = new MatchFilterDraft(initial);
  draft.basic.collections.push('News');
  Object.assign(draft.review, { source: ' @news ', start: '2026-02-02', end: '2026-02-01' });
  assert.equal(draft.invalidDates, true);
  draft.review.end = draft.review.start;
  assert.equal(draft.invalidDates, false);
  const saved = draft.snapshot();
  draft.basic.collections.pop();
  draft.reset();
  assert.equal(saved.review.source, '@news');
  assert.deepEqual(saved.collections, ['Work', 'News']);
  assert.equal(initial.review.source, 'original');
  assert.deepEqual(initial.collections, ['Work']);
  assert.deepEqual(draft.snapshot(), { search: '', collections: [], kind: '',
    sortBy: 'detectedAt', review: defaults });
});
