import assert from 'node:assert/strict';
import test from 'node:test';
import { TelegramSessions } from '../src/main/grpc/protocol.js';
import { deliveryGoal } from '../src/renderer/features/monitoring/collectionStatus.ts';

function decode(performance) {
  const rpc = Object.values(TelegramSessions.service).find(row => row.originalName === 'listMonitoring');
  return rpc.responseDeserialize(rpc.responseSerialize({ performance })).performance;
}

test('the five-minute goal includes historical comments even when the fresh hourly sample meets the target', () => {
  const report = decode({ comments: { count: 51, p95Ms: 115000 }, onTimeComments: 51, measuredComments: 54,
    cpuPercent: 0, deliveryWidth: 4 });
  assert.equal(report.cpuPercent, 0);
  assert.equal(report.deliveryWidth, 4);
  assert.deepEqual(deliveryGoal(report), { met: false, share: '94,4%', counts: '51 из 54' });
});

test('the target is inclusive at 95% and a near miss is never displayed as success', () => {
  const goal = (onTimeComments, measuredComments) => deliveryGoal(decode({ onTimeComments, measuredComments }));
  assert.deepEqual(goal(19, 20), { met: true, share: '95%', counts: '19 из 20' });
  assert.equal(goal(9499, 10000).met, false);
  assert.equal(goal(9499, 10000).share, '94,9%');
  assert.equal(goal(1, 1).share, '100%');
  assert.equal(goal(0, 1).share, '0%');
  assert.equal(goal(0, 0).met, null);
  assert.equal(goal(2, 1), undefined);
});

test('legacy and partial reports leave optional metrics unavailable', () => {
  const old = decode({ comments: { count: 24, p95Ms: 30000 } });
  assert.equal(old.cpuPercent, undefined);
  assert.equal(old.deliveryWidth, undefined);
  for (const report of [old, null, undefined, decode({ measuredComments: 32 }), decode({ onTimeComments: 0 })]) {
    assert.equal(deliveryGoal(report), undefined);
  }
});
