import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick, ref } from 'vue';
import { describeSessionError } from '../src/renderer/resources/sessionErrors.js';
import { useSessionErrorJournal } from '../src/renderer/features/sessions/useSessionErrorJournal.js';

const now = Date.parse('2026-05-03T12:00:00Z');
const base = { operation: 'rpc', method: 'channels.JoinChannel', reason: 'FLOOD_WAIT', rpcCode: 420 };

test('journal describes the failed operation and distinguishes a pending wait from a historical deadline', () => {
  const entry = { ...base, retryAt: '2026-05-03T12:00:05Z' };
  const pending = describeSessionError(entry, now);
  assert.match(pending.operation, /вступление/i);
  assert.match(pending.reason, /частот/i);
  assert.equal(pending.retry.kind, 'wait');
  assert.equal(describeSessionError(entry, now + 5000).retry.kind, 'elapsed');
});

test('journal distinguishes account restrictions, session recovery, wrong input, and unspecified waits', () => {
  assert.match(describeSessionError({ ...base, reason: 'FROZEN_METHOD_INVALID' }, now).retry.label, /снятия ограничения/);
  assert.match(describeSessionError({ ...base, reason: 'AUTH_KEY_DUPLICATED' }, now).retry.label, /входа/);
  assert.match(describeSessionError({ ...base, reason: 'USER_DEACTIVATED_BAN' }, now).retry.label, /снятия блокировки/);
  assert.match(describeSessionError({ ...base, operation: 'login', method: '', reason: 'PHONE_CODE_INVALID' }, now).retry.label, /кода/);
  assert.equal(describeSessionError({ ...base, reason: 'RPC_ERROR', retryAt: '' }, now).retry.kind, 'unknown');
  assert.equal(describeSessionError({ ...base, retryAt: 'invalid' }, now).retry.kind, 'unknown');
  assert.match(describeSessionError({ ...base, reason: 'RPC_ERROR', rpcCode: 429 }, now).reason, /частот/i);
});

test('unrecognized API methods and reasons keep their identifiers available without inventing a retry time', () => {
  const entry = { ...base, method: 'messages.FutureMethod', reason: 'NEW_ERROR' };
  const view = describeSessionError(entry, now);
  assert.equal(view.operation, entry.method);
  assert.equal(view.retry.kind, 'unknown');
  assert.ok(view.reason);
});

test('changing accounts and closing the journal discard outstanding page responses', async t => {
  const requests = [];
  const previousWindow = globalThis.window;
  globalThis.window = { spektrTelegram: { listSessionErrors(query) {
    const pending = Promise.withResolvers();
    requests.push({ ...query, ...pending });
    return pending.promise;
  } } };
  const scope = effectScope();
  t.after(() => {
    scope.stop();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });

  const account = ref('first');
  const journal = scope.run(() => useSessionErrorJournal(() => account.value));
  account.value = 'second';
  await nextTick();
  assert.deepEqual(requests.map(request => request.accountName), ['first', 'second']);
  requests[0].reject(new Error('obsolete'));
  await nextTick();
  assert.equal(journal.loading.value, true);
  assert.equal(journal.error.value, '');
  requests[1].resolve({ entries: [{ ...base, id: '2' }], nextBeforeId: '2' });
  await nextTick();
  const more = journal.readPage(true);
  assert.equal(requests[2].beforeId, '2');
  scope.stop();
  requests[2].resolve({ entries: [{ ...base, id: '1' }], nextBeforeId: '' });
  assert.equal(await more, undefined);
  assert.deepEqual(journal.rows.value.map(row => row.entry.id), ['2']);
});
