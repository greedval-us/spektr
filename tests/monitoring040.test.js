import assert from 'node:assert/strict';
import test from 'node:test';
import { TelegramSessions } from '../src/main/grpc/protocol.js';
import { publicationGoal } from '../src/renderer/features/monitoring/collectionStatus.ts';
import { discussionCoverage } from '../src/renderer/features/monitoring/discussionCoverage.ts';

function decode(performance) {
  const rpc = TelegramSessions.service.ListMonitoring;
  return rpc.responseDeserialize(rpc.responseSerialize({ performance }));
}

test('040 completed publication window is independent of older detection-time metrics', () => {
  assert.equal(publicationGoal(decode({ measuredComments: 20 }).performance.commentDelivery), undefined);
  const goal = data => publicationGoal(decode({ commentDelivery: data }).performance.commentDelivery);
  assert.equal(goal({ partial: true }).period, '');
  assert.equal(goal({ partial: true }).share, '');
  assert.equal(goal({ count: 1, onTime: 1 }).share, '100%');
  assert.equal(goal({ count: 1, onTime: 2 }), undefined);
  const late = goal({ count: 20001, onTime: 20000, activeThreads: 508, maximumMs: 1800001,
    fromAt: '2026-12-23T10:30:00Z', untilAt: '2026-12-23T11:30:00Z', late30m: { unknown: 1 },
    late5m: { waiting: 4, unchecked: 7, unknown: 9 } });
  assert.equal(late.share, '99,99%');
  assert.equal(late.maximumMs, 1800001);
  assert.equal(late.activeThreads, 508);
  assert.deepEqual(late.misses.map(m => m.total), [1,20]);
  assert.ok(late.period);
});

test('040 check intervals and latency zeros are absent for older servers', () => {
  const metrics = { averageResponseMs: 0, averageCheckIntervalMs: 0, maximumCheckIntervalMs: 999,
    unchecked1800s: 0 };
  const current = discussionCoverage(decode({ discussionCoverage: metrics }), []);
  const legacy = discussionCoverage(decode({ discussionCoverage: { requests: 42 } }), []);
  for (const [key, value] of Object.entries(metrics)) {
    assert.equal(current[key], value);
    assert.equal(legacy[key], undefined);
  }
});
