import assert from 'node:assert/strict';
import test from 'node:test';
import { MatchFilterDraft } from '../src/renderer/features/matches/MatchFilterDraft.ts';
import { defaults } from '../src/renderer/features/matches/review.ts';

test('editing and resetting a filter leave the applied query and exported snapshots intact', () => {
  const initial = { search: 'query', kind: 'comment', minPriority: '0', collection: 'Work',
    sortBy: 'detectedAt', review: { ...defaults, source: 'original' } };
  const draft = new MatchFilterDraft(initial);
  draft.basic.minPriority = '8';
  Object.assign(draft.review, { source: ' @news ', start: '2026-02-02', end: '2026-02-01' });
  assert.equal(draft.invalid, true);
  draft.review.end = draft.review.start;
  assert.equal(draft.invalid, false);
  const saved = draft.snapshot();
  draft.reset();
  assert.equal(saved.review.source, '@news');
  assert.equal(saved.minPriority, '8');
  assert.equal(initial.review.source, 'original');
  assert.equal(initial.minPriority, '0');
  assert.deepEqual(draft.snapshot(), { search: '', collection: '', kind: '', minPriority: '',
    sortBy: 'detectedAt', review: defaults });
});
