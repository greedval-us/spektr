import assert from 'node:assert/strict';
import test from 'node:test';
import { TelegramSessions } from '../src/main/grpc/protocol.js';
import { discussionCoverage } from '../src/renderer/features/monitoring/discussionCoverage.ts';

function coverage(data, sessions = [], writes) {
  const rpc = Object.values(TelegramSessions.service).find(method => method.originalName === 'listMonitoring');
  const report = rpc.responseDeserialize(rpc.responseSerialize({ performance: { discussionCoverage: data }, writes }));
  return discussionCoverage(report, sessions);
}

test('discussion metrics distinguish legacy reports, empty windows and measured zeros', () => {
  assert.equal(discussionCoverage(undefined, []), undefined);
  assert.equal(coverage(undefined), undefined);
  const empty = coverage({});
  assert.equal(empty.perCheck, undefined);
  assert.equal(empty.wait, 'Нет замера');
  assert.equal(empty.fresh, 'Нет замера');
  assert.equal(empty.history, 'Нет замера');
  assert.equal(empty.observed, '0 с');
  const zero = coverage({ requests: 1, checks: 1, requestsPerCheck: 0, observedSeconds: 3600 }, [
    { freshCommentSeconds: 0, commentLagSeconds: 0 },
  ]);
  assert.equal(zero.perCheck, '0');
  assert.equal(zero.wait, '0 мс');
  assert.equal(zero.busy, '0%');
  assert.equal(zero.fresh, 'Без отставания');
  assert.equal(zero.eta, undefined);
  assert.equal(zero.observed, undefined);
  assert.equal(zero.causes, '');
});

test('the worst historical gap owns its forecast even when the slowest fresh check belongs to another session', () => {
  const faster = { freshCommentSeconds: 259, commentLagSeconds: 5, commentEtaSeconds: 3 };
  const slower = { freshCommentSeconds: 0, commentLagSeconds: 600 };
  assert.equal(coverage({}, [faster, slower]).eta, undefined);
  const report = coverage({ observedSeconds: 312 }, [{ ...slower, commentEtaSeconds: 120 }, faster]);
  assert.equal(report.fresh, '4 мин 19 с');
  assert.equal(report.history, '10 мин 0 с');
  assert.equal(report.eta, '≈ 2 мин 0 с');
  assert.equal(report.observed, '5 мин');
});

test('lack of counters alone does not explain a delay, observed queue pressure and interruptions can', () => {
  const data = { total: 6, withoutCounters: 6, unchecked5m: 2, withoutNotifications: 2, requests: 9 };
  assert.equal(coverage(data).causes, '');
  const report = coverage({ ...data, withoutNotifications: 6, averageQueueMs: 5600 }, [
    { rpcActivity: { recovering: true }, stalledDiscussions: 1 },
  ], { replies: { paused: true } });
  assert.match(report.causes, /приостановлена запись/);
  assert.match(report.causes, /ограничения Telegram/);
  assert.match(report.causes, /без прогресса/);
  assert.match(report.causes, /очередь запросов/);
  assert.match(report.causes, /без уведомлений/);
});
