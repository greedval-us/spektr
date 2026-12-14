import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { MatchAlerts, alertSummary } from '../src/main/matchAlerts.js';
import { alertCheckpoint } from '../src/main/settings/alertCheckpoint.js';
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

test('one silent summary spans multiple pages after restart and the next alert is live', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  const saved = [];
  const pages = { '': ['9', []], 3: ['5', [2, 8]], 5: ['9', [8, 3]], 9: ['10', [8]] };
  const alerts = new MatchAlerts({
    checkpoint: () => ({ cursor: '3', save: id => saved.push(id) }),
    async read(cursor) {
      const [lastId, priorities] = pages[cursor];
      return { lastId, priorities, startHour: 0, endHour: 0 };
    },
    beep: () => events.push('sound'),
    show: (...args) => events.push(args),
  });
  alerts.configure({ 8: 'both', 2: 'system' });
  alerts.connect(true);
  await setImmediate();
  assert.deepEqual(events, [[3, 8, true]]);
  t.mock.timers.tick(5000);
  await setImmediate();
  alerts.connect(false);
  assert.deepEqual(events, [[3, 8, true], 'sound', [1, 8]]);
  assert.deepEqual(saved, ['9', '10']);
});

test('alert positions are scoped to the saved endpoint and credentials without storing the token', () => {
  let data = { theme: 'light' };
  const profile = { read: () => data, write: next => { data = next; } };
  const access = { ip: '127.0.0.1', port: 50051, tls: false, token: 'test-only-secret' };
  const checkpoint = alertCheckpoint(profile, access);
  assert.equal(checkpoint.cursor, '');
  data.theme = 'dark';
  checkpoint.save('9007199254740998');
  assert.equal(data.theme, 'dark');
  assert.equal(JSON.stringify(data).includes(access.token), false);
  assert.equal(alertCheckpoint(profile, access).cursor, '9007199254740998');
  for (const changed of [{ ip: '127.0.0.2' }, { token: 'different' }, { tls: true }, { port: 50052 }]) {
    assert.equal(alertCheckpoint(profile, { ...access, ...changed }).cursor, '');
  }
});
