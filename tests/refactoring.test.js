import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import test from 'node:test';
import { createPinia } from 'pinia';
import { createApp, effectScope } from 'vue';
import { createServerProfile } from '../src/main/settings/serverProfile.js';
import { createAutoConnection } from '../src/main/connection/autoConnection.js';
import { createTelegramTransport } from '../src/main/grpc/transport.js';
import { RECONNECT } from '../src/main/config/transport.js';
import { desktopKey } from '../src/renderer/api/desktop.ts';
import { useSessionsStore } from '../src/renderer/features/sessions/stores/sessions.ts';
import { useTargetQueueStore } from '../src/renderer/features/targets/stores/targetQueue.ts';
import { useSessionLogin } from '../src/renderer/features/sessions/useSessionLogin.ts';
import { useRuleFile } from '../src/renderer/features/rules/useRuleFile.ts';

test('an active probe reads and decrypts one profile snapshot and never publishes a token', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let reads = 0, decrypts = 0, probes = 0;
  let data = { serverEndpoint: { ip: '127.0.0.1', port: 3000 }, serverCredentials: 'dGVzdA==' };
  const store = createServerProfile({ read() { reads++; return data; } }, {
    isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'test',
    decryptString() {
      decrypts++;
      return JSON.stringify({ ip: '127.0.0.1', healthPort: 3000, port: 50051, tls: false, token: 'private-test' });
    },
  });
  const transport = createTelegramTransport(store, () => {}, target => ({
    target, close() {}, async probe() { probes++; },
  }));
  const states = [];
  const manager = createAutoConnection({ store, telegram: transport, publish: value => states.push(value) });
  t.after(manager.stop);
  manager.sync();
  t.mock.timers.tick(0);
  await flush();
  assert.equal(states.at(-1).configured, true);
  reads = decrypts = probes = 0;
  t.mock.timers.tick(RECONNECT.probeIntervalMs);
  await flush();
  assert.deepEqual({ reads, decrypts, probes }, { reads: 1, decrypts: 1, probes: 1 });
  assert.ok(!JSON.stringify([states, store.readConnectionSnapshot()]).includes('private-test'));
  data = {};
  t.mock.timers.tick(RECONNECT.probeIntervalMs);
  await flush();
  assert.equal(states.at(-1).configured, false);
  assert.equal(probes, 1);
});

test('an injected queue API recovers from 100 obsolete cursors in three calls', async () => {
  const pinia = createPinia();
  let calls = 0, cleared = false;
  const targets = {
    async listTargets({ beforeId }) {
      calls++;
      const id = String(1000 - calls);
      if (cleared) return { targets: beforeId ? [] : [{ id: '1' }], nextBeforeId: '' };
      return { targets: [{ id }], nextBeforeId: id };
    },
  };
  createApp({}).provide(desktopKey, { targets }).use(pinia);
  const queue = useTargetQueueStore(pinia);
  await queue.readPage();
  for (let i = 1; i < 100; i++) await queue.readPage('next');
  assert.equal(queue.pageNumber, 100);
  cleared = true;
  calls = 0;
  await queue.readPage();
  assert.equal(calls, 3);
  assert.equal(queue.pageNumber, 1);
  assert.equal(queue.targets[0].id, '1');
});

test('a login cancelled during an answer ignores late success and clears the answer', async () => {
  const scope = effectScope();
  const reply = Promise.withResolvers();
  let cancelled = 0;
  const login = scope.run(() => useSessionLogin({
    startLogin: async () => ({ challenge: { kind: 'PHONE_CODE' } }),
    answerLogin: () => reply.promise, cancelLogin: async () => { cancelled++; },
  }, assert.fail, () => {}));
  await login.advance();
  login.answer.value = '1234';
  const pending = login.advance();
  assert.equal(login.answer.value, '');
  await login.cancel();
  reply.resolve({ connected: { accountName: 'old' } });
  await pending;
  scope.stop();
  assert.equal(cancelled, 1);
});

test('changing file or closing the form disposes the previous reader and ignores late replies', () => {
  const scope = effectScope();
  const workers = [];
  const file = scope.run(() => useRuleFile(() => {
    const worker = { postMessage() {}, terminate() { this.stopped = true; } };
    workers.push(worker);
    return worker;
  }));
  for (const name of ['old', 'current']) file.selectFile({ currentTarget: { files: [name] } });
  assert.ok(workers[0].stopped);
  workers[0].onmessage({ data: { rules: ['old'] } });
  assert.equal(file.reading.value, true);
  scope.stop();
  assert.ok(workers[1].stopped);
  workers[1].onmessage({ data: { rules: ['late'] } });
  assert.deepEqual(file.rules.value, []);
});

test('pending target hints reuse recent sessions while manual refresh and endpoint changes bypass the cache', async () => {
  const pinia = createPinia();
  let calls = 0;
  const sessions = {
    async listSessions() {
      calls++;
      return { sessions: [{ connected: true, acceptsJoins: calls > 1 }] };
    },
  };
  createApp({}).provide(desktopKey, { sessions, targets: {} }).use(pinia);
  const store = useSessionsStore(pinia);
  await store.refreshParticipation();
  await store.refreshParticipation();
  assert.equal(calls, 1);
  assert.equal(store.acceptsJoins, false);
  await store.refreshParticipation(true);
  assert.equal(store.acceptsJoins, true);
  store.reset();
  await store.refreshParticipation();
  assert.equal(calls, 3);
});

test('a successful poll restores the participation cache without hiding a failed command', async t => {
  const pinia = createPinia();
  const row = { accountName: 'reader', userId: '42', connected: true, acceptsJoins: false };
  const listSessions = t.mock.fn(async () => ({ sessions: [row] }));
  const sessions = { listSessions, async setParticipation() { throw new Error('write failed'); } };
  createApp({}).provide(desktopKey, { sessions, targets: {} }).use(pinia);
  const store = useSessionsStore(pinia);
  await store.refresh();
  await store.setParticipation(row, true);
  assert.equal(store.acceptsJoins, null);
  await store.refreshParticipation();
  await store.refreshParticipation();
  assert.equal(listSessions.mock.callCount(), 2);
  assert.equal(store.acceptsJoins, false);
  assert.equal(store.error, 'write failed');
});

test('a successful poll replaces a stale error from a manual session read', async t => {
  const pinia = createPinia();
  const listSessions = t.mock.fn(async () => ({ sessions: [] }));
  createApp({}).provide(desktopKey, { sessions: { listSessions }, targets: {} }).use(pinia);
  const store = useSessionsStore(pinia);
  await store.refresh();
  listSessions.mock.mockImplementationOnce(async () => { throw new Error('read failed'); });
  await store.refresh();
  assert.equal(store.error, 'read failed');
  await store.refreshParticipation();
  assert.equal(store.error, '');
  assert.equal(store.acceptsJoins, false);
});
