import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { effectScope } from 'vue';
import { workspacePolling } from '../src/renderer/config/workspace.js';
import { createCaptureActions } from '../src/main/grpc/capture.js';
import { useUnavailableGroups } from '../src/renderer/features/monitoring/useUnavailableGroups.ts';
import { accessFilters, accessReason } from '../src/renderer/resources/groupAccess.ts';
import { unavailableFilters } from '../src/shared/config/capture.js';

test('registry requests accept known states and bind access actions to the correct revision and candidate', () => {
  const api = createCaptureActions({ unary: (_, request) => request });
  const plain = { search: 'test', offset: 50 };
  assert.deepEqual(api.listMonitoring(plain), plain);
  for (const unavailableFilter of unavailableFilters) {
    assert.ok(accessFilters[unavailableFilter]);
    assert.deepEqual(api.listMonitoring({ ...plain, unavailableFilter }), { ...plain, unavailableFilter });
  }
  for (const unavailableFilter of ['constructor', '', 'unknown', null, ['all']]) {
    assert.throws(() => api.listMonitoring({ ...plain, unavailableFilter }), /данные/);
  }
  const row = { accountName: 'reader', userId: '5', chatId: '-8' };
  for (const [action, revision] of [['access_check', '1:0'], ['reassign', '2:9007199254740995'], ['check', '0']]) {
    assert.deepEqual(api.controlSource({ ...row, action, revision }), { ...row, action, revision });
  }
  for (const [action, revision] of [['reassign', '1:0'], ['reassign', '0:5'], ['reassign', '1:2:3'],
    ['reassign', '8:9223372036854775808'], ['access_check', '9'], ['check', '1:2'], ['retry', '2:0']]) {
    assert.throws(() => api.controlSource({ ...row, action, revision }), /данные/);
  }
  assert.equal(accessReason('constructor'), 'Причина неизвестна.');
});

function registry(t, listMonitoring, controlSource = assert.fail) {
  const scope = effectScope();
  globalThis.window = { spektrTelegram: { listMonitoring, controlSource } };
  t.after(() => { scope.stop(); delete globalThis.window; });
  return scope.run(useUnavailableGroups);
}

function enablePolling(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.document = { visibilityState: 'visible' };
  t.after(() => { delete globalThis.document; });
}

for (const [change, patch] of Object.entries({
  revision: { revision: '2:9' }, replacement: { replacementAccount: 'other' }, permission: { canReassign: false },
  unchanged: {},
})) {
  test('queued reassignment rechecks the result of polling: ' + change, async t => {
    enablePolling(t);
    const actions = [];
    const row = { accountName: 'reader', userId: '5', chatId: '-8', revision: '1:9', canReassign: true, replacementAccount: 'next' };
    const initial = { accessRegistry: true, unavailableGroups: [row], total: 1 };
    const poll = Promise.withResolvers();
    let calls = 0;
    const model = registry(t, async () => ++calls === 1 ? initial : poll.promise, async input => { actions.push(input); });
    await setImmediate();
    t.mock.timers.tick(workspacePolling.participationIntervalMs);
    assert.equal(calls, 2);
    model.command(row, 'reassign');
    poll.resolve({ ...initial, unavailableGroups: [{ ...row, ...patch }] });
    await setImmediate();
    assert.equal(model.busy.value, false);
    assert.equal(actions.length, change === 'unchanged' ? 1 : 0);
    if (!actions.length) assert.match(model.notice.value, /изменились/);
  });
}

test('changing the search during a poll rejects stale commands and starts the new query on the first page', async t => {
  enablePolling(t);
  const requests = [];
  const row = { canCheck: true };
  const initial = { accessRegistry: true, unavailableGroups: [row], total: 101 };
  const poll = Promise.withResolvers();
  const actions = [];
  const model = registry(t, async query => {
    requests.push(query);
    return requests.length === 3 ? poll.promise : initial;
  }, async input => { actions.push(input); });
  await setImmediate();
  model.refresh(50);
  await setImmediate();
  t.mock.timers.tick(workspacePolling.participationIntervalMs);
  model.search.value = ' books ';
  model.command(row, 'access_check');
  await setImmediate();
  t.mock.timers.tick(workspacePolling.searchDelayMs);
  poll.resolve({ ...initial, unavailableGroups: [] });
  await setImmediate();
  assert.deepEqual(actions, []);
  assert.equal(requests.length, 4);
  assert.deepEqual(requests.at(-1), { unavailableFilter: 'all', search: 'books', offset: 0 });
});

test('a failed poll blocks the queued command and further clicks until a successful refresh', async t => {
  enablePolling(t);
  const actions = [];
  const row = { accountName: 'reader', userId: '5', chatId: '-8', revision: '1:0', canCheck: true };
  const poll = Promise.withResolvers();
  let calls = 0;
  const model = registry(t, async () => ++calls === 2 ? poll.promise :
    { accessRegistry: true, unavailableGroups: [row], total: 1 }, async input => { actions.push(input); });
  await setImmediate();
  t.mock.timers.tick(workspacePolling.participationIntervalMs);
  model.command(row, 'access_check');
  poll.reject(new Error('offline'));
  await setImmediate();
  assert.equal(model.error.value, 'offline');
  model.command(row, 'access_check');
  assert.equal(model.busy.value, false);
  assert.deepEqual(actions, []);
  model.refresh();
  await setImmediate();
  assert.equal(model.error.value, '');
  model.command(row, 'access_check');
  await setImmediate();
  assert.equal(actions.length, 1);
});

test('a legacy monitoring response cannot be used as an empty registry or as an actionable group', async t => {
  const row = { canCheck: true };
  const model = registry(t, async () => ({ sources: [row], total: 1 }));
  await t.waitFor(() => assert.equal(model.busy.value, false));
  assert.match(model.error.value, /обновите Spektr Server/);
  assert.equal(model.page.value, undefined);
  model.command(row, 'access_check');
  assert.equal(model.busy.value, false);
});

test('registry resets a vanished last page and rejects commands on replaced or ineligible rows', async t => {
  const requests = [];
  const actions = [];
  const model = registry(t, async ({ offset }) => {
    requests.push(offset);
    const row = { accountName: 'reader', userId: '5', chatId: '-8', revision: '1:0', canCheck: true };
    return { accessRegistry: true, unavailableGroups: offset ? [] : [row], total: 1 };
  }, async input => { actions.push(input); });
  await t.waitFor(() => assert.equal(model.busy.value, false));
  const old = model.page.value.unavailableGroups[0];
  model.refresh(50);
  await t.waitFor(() => assert.equal(model.busy.value, false));
  assert.deepEqual(requests, [0, 50, 0]);
  assert.equal(model.offset.value, 0);
  const current = model.page.value.unavailableGroups[0];
  model.command(old, 'access_check');
  model.command(current, 'reassign');
  assert.equal(model.busy.value, false);
  model.command(current, 'access_check');
  model.command(current, 'access_check');
  await t.waitFor(() => assert.equal(model.busy.value, false));
  assert.deepEqual(actions, [{ accountName: 'reader', userId: '5', chatId: '-8', revision: '1:0', action: 'access_check' }]);
});
