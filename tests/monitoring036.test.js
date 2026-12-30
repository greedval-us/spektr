import assert from 'node:assert/strict';
import test from 'node:test';
import { TelegramSessions } from '../src/main/grpc/protocol.js';
import { readMetrics } from '../src/renderer/resources/sessionHealth.ts';
import { assignmentReason } from '../src/renderer/features/sessions/assignmentReason.ts';

function decode(method, response) {
  const rpc = Object.values(TelegramSessions.service).find(row => row.originalName === method);
  return rpc.responseDeserialize(rpc.responseSerialize(response));
}

test('comment windows and signed backlog changes preserve zero and omit unknown values on older servers', () => {
  const performance = { comments5m: { count: 3 }, comments: { count: 24 }, comments24h: { count: 280 },
    delayed5m: 7, delayed15m: 2, delayed30m: 0, backlogDelta: -7, recoverySeconds: 300 };
  const p = decode('listMonitoring', { performance }).performance;
  assert.deepEqual([p.comments5m.count, p.comments.count, p.comments24h.count], [3, 24, 280]);
  assert.deepEqual([p.delayed5m, p.delayed15m, p.delayed30m, p.backlogDelta, p.recoverySeconds], [7, 2, 0, -7, 300]);
  const old = decode('listMonitoring', { performance: { comments: { count: 4 } } }).performance;
  for (const key of ['comments5m', 'comments24h', 'delayed5m', 'delayed15m', 'delayed30m', 'backlogDelta', 'recoverySeconds']) {
    assert.equal(old[key], undefined);
  }
});

test('page shares weight responses across sessions and exclude metadata cache hits', () => {
  const { sessions } = decode('listSessions', { sessions: [
    { localQueueP90Ms: 0, schedulerSparePercent: 6,
      rpcActivity: { pageReads: 90, emptyPages: 18, repeatedPages: 2, cacheHits: 42 } },
    { rpcActivity: { pageReads: 10, emptyPages: 2, repeatedPages: 3, cacheHits: 1 } },
  ] });
  assert.equal(sessions[0].localQueueP90Ms, 0);
  assert.equal(sessions[0].schedulerSparePercent, 6);
  assert.deepEqual(readMetrics(sessions).map(([, value]) => value), ['100', '75 · 75%', '20 · 20%', '5 · 5%', '43']);
  assert.deepEqual(readMetrics([]), []);
  assert.deepEqual(readMetrics([...sessions, { rpcActivity: {} }]), []);
  assert.deepEqual(readMetrics([{ rpcActivity: { pageReads: 4, emptyPages: 3, repeatedPages: 2 } }]), []);
  assert.deepEqual(readMetrics([{ rpcActivity: { pageReads: 0, emptyPages: 0, repeatedPages: 0, cacheHits: 0 } }])
    .map(([, value]) => value), ['0', '0', '0', '0', '0']);
});

test('assignment reasons distinguish dispatcher pressure, local queues and Telegram recovery', () => {
  assert.match(assignmentReason('global_capacity'), /общей очереди/);
  assert.match(assignmentReason('local_capacity'), /сессии/);
  assert.match(assignmentReason('recovering'), /Telegram/);
});
