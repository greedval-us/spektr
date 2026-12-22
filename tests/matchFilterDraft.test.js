import assert from 'node:assert/strict';
import test from 'node:test';
import { MatchFilterDraft } from '../src/renderer/features/matches/MatchFilterDraft.ts';
import { defaults } from '../src/renderer/features/matches/review.ts';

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
