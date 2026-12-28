import assert from 'node:assert/strict';
import test from 'node:test';
import { archiveCounts, reviewTime, rootSummary, scheduledReply } from '../src/renderer/features/monitoring/collectionStatus.ts';
import { healthTime } from '../src/renderer/resources/sessionHealth.ts';
import { checkLabel } from '../src/renderer/resources/replyDiagnostics.ts';

test('the archive breakdown does not count per-message restrictions as chat exits', () => {
  const counts = fields => archiveCounts(fields).map(([, count]) => count);
  assert.deepEqual(counts({}), []);
  assert.deepEqual(counts({ archivedReplies: 3 }), [3]);
  assert.deepEqual(counts({ archivedReplies: 0, protectedReplies: 2, beforeJoinReplies: 1 }), [0, 2, 1]);
  assert.deepEqual(counts({ archivedReplies: 2, protectedReplies: 1, beforeJoinReplies: 0 }), [2, 1, 0]);
  assert.deepEqual(counts({ archivedReplies: 2, protectedReplies: 4, beforeJoinReplies: 1 }), [2, 4, 1]);
  assert.deepEqual(archiveCounts({ protectedReplies: 1 }), [['В архиве из-за ограничений Telegram', 1]]);
  assert.equal(rootSummary({ missingRoots: 3 }), undefined);
  assert.match(rootSummary({ missingRoots: 0, dependentReplies: 0 }), /· 0.*· 0/);
});

test('only waiting items display the review threshold, never a stale retry time', () => {
  const source = { paused: false, mode: 'all', state: 'current' };
  const times = { reviewAfter: '2026-12-24T12:00:00Z', retryAt: '2026-12-23T12:00:00Z' };
  const wait = { ...times, queueState: 'review_wait' };
  assert.equal(reviewTime(wait, source), healthTime(wait.reviewAfter));
  assert.equal(scheduledReply(source, wait), false);
  assert.equal(reviewTime({ ...wait, reviewAfter: 'bad' }, source), undefined);
  for (const queueState of ['archived_before_join', 'archived_protected', 'paused', 'exhausted', 'unavailable']) {
    const item = { ...times, queueState };
    assert.equal(reviewTime(item, source), undefined);
    assert.equal(scheduledReply(source, item), false);
  }
  assert.equal(reviewTime({ ...times, queueState: 'active' }, source), undefined);
  assert.match(checkLabel('root', 'history_deferred'), /Попытка не израсходована/);
});

test('a newer reader status overrides old retry timestamps, including member-only reviews', () => {
  const source = { paused: false, mode: 'all', state: 'current' };
  const item = { retryAt: '2026-12-24T12:00:00Z', queueState: 'active' };
  const review = { queueState: 'review_wait', reviewAfter: item.retryAt };
  for (const state of ['protected', 'unavailable', 'paused', 'archived']) {
    assert.equal(scheduledReply({ ...source, state }, item), false, state);
    assert.equal(reviewTime(review, { ...source, state }), undefined, state);
  }
  for (const accessStatus of ['failed', 'joining']) {
    const guest = { ...source, accessStatus };
    assert.equal(scheduledReply(guest, item), true);
    assert.equal(reviewTime(review, guest), undefined);
  }
  const legacyGuest = { ...source, state: 'visitor' };
  assert.equal(scheduledReply(legacyGuest, item), true);
  assert.equal(reviewTime(review, legacyGuest), undefined);
  assert.equal(scheduledReply({ ...source, accessStatus: 'unsupported' }, item), false);
  assert.equal(reviewTime(review, source), healthTime(item.retryAt));
});
