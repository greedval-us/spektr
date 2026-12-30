import assert from 'node:assert/strict';
import test from 'node:test';
import { TelegramSessions } from '../src/main/grpc/protocol.js';
import { deliveryGoal } from '../src/renderer/features/monitoring/collectionStatus.ts';
import { discussionCoverage } from '../src/renderer/features/monitoring/discussionCoverage.ts';
import { duration } from '../src/renderer/features/monitoring/discussionLag.ts';
import { assignmentReason } from '../src/renderer/features/sessions/assignmentReason.ts';

function decode(performance) {
  const rpc = Object.values(TelegramSessions.service).find(method => method.originalName === 'listMonitoring');
  return rpc.responseDeserialize(rpc.responseSerialize({ performance }));
}

function coverage(data) {
  return discussionCoverage(decode({ discussionCoverage: data }), []);
}

test('the inclusive counters in 038 are distinct from the four strict age thresholds in 039', () => {
  const old = { total: 9, unchecked3m: 7, unchecked5m: 2, unchecked10m: 0, unchecked15m: 0 };
  const legacy = coverage(old);
  assert.deepEqual(legacy.ages, [['От 3 мин', 7], ['От 5 мин', 2], ['От 10 мин', 0], ['От 15 мин', 0]]);
  assert.equal(legacy.atRisk, undefined);
  assert.deepEqual(legacy.recent, []);
  const current = coverage({ ...old, unchecked180s: 6, unchecked210s: 5, unchecked240s: 3, unchecked300s: 0,
    oldestUncheckedSeconds: 300, atRisk: 4 });
  assert.deepEqual(current.ages, [['Свыше 180 с', 6], ['Свыше 210 с', 5], ['Свыше 240 с', 3], ['Свыше 300 с', 0]]);
  assert.equal(current.atRisk, 4);
  assert.equal(current.oldestUncheckedSeconds, 300);
  assert.equal(current.sweep, undefined);
  assert.equal(current.capacity, undefined);
});

test('measured zeros, dispatches and logical reads are distinct from an unavailable forecast', () => {
  const result = coverage({ total: 1, atRisk: 0, capacity: 0, checks5m: 5, freshChecks5m: 0, requests5m: 2,
    discussionRequests5m: 4, sweepSeconds: 301 });
  assert.equal(result.atRisk, 0);
  assert.equal(result.capacity, 0);
  assert.equal(result.sweep, '301 с');
  assert.deepEqual(result.recent.map(([, count]) => count), [2, 4, 5, 0]);
});

test('only known explanations are shown and an overdue check is not its own cause', () => {
  const data = { total: 1, atRisk: 1, unchecked300s: 1, risks: ['overdue', 'unknown', 'constructor'] };
  assert.equal(coverage(data).causes, '');
  const result = coverage({ ...data, risks: [...data.risks, 'telegram_wait', 'queue', 'queue'] });
  assert.equal(result.causes, 'пауза Telegram, долгое ожидание в очереди сессии');
  assert.match(assignmentReason('deadline_risk'), /обсуждения за 5 минут/);
});

test('fresh percentiles preserve a one-millisecond miss and never replace the hourly target with backfill', () => {
  const p = decode({ freshComments: { count: 20, onTime: 19, p95Ms: 300000, p99Ms: 300001, maximumMs: 300001 },
    onTimeComments: 19, measuredComments: 21 }).performance;
  assert.equal(p.freshComments.onTime, 19);
  assert.equal(duration(p.freshComments.p95Ms, 3), '300 с');
  assert.equal(duration(p.freshComments.p99Ms, 3), '300,001 с');
  assert.equal(p.freshComments.maximumMs, 300001);
  assert.equal(deliveryGoal(p).met, false);
  assert.equal(decode({ comments: { count: 20 } }).performance.freshComments, undefined);
});
