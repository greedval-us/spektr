import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { MatchAlerts, alertSummary } from '../src/main/matchAlerts.js';
import { withinAlertHours } from '../src/shared/alertHours.js';

test('independent channels combine only eligible captures and respect overnight hours', () => {
  const channels = { 0: 'sound', 2: 'system', 8: 'both' };
  assert.deepEqual(alertSummary([0, 0, 42], channels), { sound: true, count: 0, highest: 0 });
  assert.deepEqual(alertSummary([2], channels), { sound: false, count: 1, highest: 2 });
  assert.deepEqual(alertSummary([2, 8, 0, 8, 9], channels), { sound: true, count: 3, highest: 8 });
  for (const [hour, expected] of [[21, false], [22, true], [3, true], [6, false]]) {
    assert.equal(withinAlertHours(22, 6, hour), expected);
  }
  assert.ok(withinAlertHours(0, 0, 0));
});

test('alerts skip history, retain a bigint cursor on failure and discard replies after disconnect', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const events = [];
  const pending = Promise.withResolvers();
  const batch = id => ({ lastId: id, priorities: [8, 8], startHour: 0, endHour: 0 });
  const first = '9007199254740995';
  const next = '9007199254740996';
  const alerts = new MatchAlerts({
    async read(cursor) {
      calls.push(cursor);
      if (calls.length === 1) return batch(first);
      if (calls.length === 2) throw Error('offline');
      if (calls.length <= 4) return batch(next);
      return pending.promise;
    },
    beep: () => events.push('sound'),
    show: (count, highest) => events.push([count, highest]),
  });
  alerts.connect(true);
  assert.deepEqual(calls, []);
  alerts.configure({ 8: 'both' });
  await setImmediate();
  assert.deepEqual(events, []);
  for (const time of [5000, 30000, 5000, 5000]) {
    t.mock.timers.tick(time);
    await setImmediate();
  }
  assert.deepEqual(calls, ['', first, first, next, next]);
  alerts.connect(false);
  pending.resolve(batch('9007199254740997'));
  await setImmediate();
  t.mock.timers.tick(60000);
  assert.equal(calls.length, 5);
  assert.deepEqual(events, ['sound', [2, 8]]);
});
