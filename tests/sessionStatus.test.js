import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, disposePinia } from 'pinia';
import { createApp, effectScope, nextTick, shallowRef } from 'vue';
import { desktopKey } from '../src/renderer/api/desktop.ts';
import { useSessionsStore } from '../src/renderer/features/sessions/stores/sessions.ts';
import { useSessionPolling } from '../src/renderer/features/sessions/useSessionPolling.ts';
import { sessionText, connectedNotice } from '../src/renderer/resources/sessions.js';

const identity = { accountName: 'reader', userId: '42' };
const online = { ...identity, connected: true };

test('repeated polls reuse unchanged session rows even after a reorder and replace changed rows', async t => {
  let rows = [online, { ...online, accountName: 'other', joinedCount: 0 }];
  const store = setup(t, { listSessions: async () => ({ sessions: structuredClone(rows) }) });
  await store.refresh();
  const [first, second] = store.sessions;
  rows = [{ ...rows[1], joinedCount: 1 }, online];
  await store.refresh(undefined, true);
  assert.equal(store.sessions[1], first);
  assert.notEqual(store.sessions[0], second);
  assert.equal(store.sessions[0].joinedCount, 1);
  rows = [{ ...rows[1], userId: '44' }];
  await store.refresh(undefined, true);
  assert.notEqual(store.sessions[0], first);
  assert.equal(store.sessions[0].userId, '44');
});

function setup(t, sessions) {
  const pinia = createPinia();
  createApp({}).provide(desktopKey, { sessions, targets: {} }).use(pinia);
  t.after(() => disposePinia(pinia));
  return useSessionsStore(pinia);
}

test('connect only announces a verified identity and drops the notice when the account changes', async t => {
  const pending = Promise.withResolvers();
  let page = pending.promise;
  const store = setup(t, { connectSession: async () => identity, listSessions: () => page });
  const connecting = store.refresh(identity.accountName);
  await Promise.resolve();
  assert.equal(store.notice, '');
  pending.resolve({ sessions: [online] });
  await connecting;
  assert.equal(store.notice, connectedNotice(identity.accountName));
  page = Promise.resolve({ sessions: [{ ...online, userId: '43' }] });
  await store.refresh(undefined, true);
  assert.equal(store.notice, '');
  page = Promise.resolve({ sessions: [online] });
  await store.refresh(undefined, true);
  assert.equal(store.notice, '');
});

test('a successful connection reply cannot override an offline, missing or replaced session', async t => {
  for (const sessions of [[], [{ ...online, connected: false }], [{ ...online, userId: '43' }]]) {
    const store = setup(t, { connectSession: async () => identity, listSessions: async () => ({ sessions }) });
    await store.refresh(identity.accountName);
    assert.deepEqual(store.sessions, sessions);
    assert.equal(store.notice, '');
    assert.equal(store.error, sessionText.changed);
  }
});

test('a failed retry cannot retain the success message of an earlier request', async t => {
  let available = true;
  const store = setup(t, {
    async connectSession() {
      if (!available) throw new Error('offline');
      return identity;
    },
    listSessions: async () => ({ sessions: [online] }),
  });
  await store.refresh(identity.accountName);
  available = false;
  await store.refresh(identity.accountName);
  assert.equal(store.error, 'offline');
  assert.equal(store.notice, '');
});

test('a new login waits for the first fresh list and rejects a different user under the same name', async t => {
  const page = Promise.withResolvers();
  const store = setup(t, { listSessions: () => page.promise });
  store.ready = true;
  store.sessions = [online];
  const enabled = shallowRef(false);
  const scope = effectScope();
  t.after(() => scope.stop());
  const polling = scope.run(() => useSessionPolling(store, () => enabled.value));
  enabled.value = true;
  const confirming = polling.waitForList(identity);
  await nextTick();
  assert.equal(store.notice, '');
  page.resolve({ sessions: [{ ...online, userId: '43' }] });
  await confirming;
  assert.equal(store.notice, '');
  assert.equal(store.error, sessionText.changed);
});

test('login verification never reuses a session poll from before login', async t => {
  const old = Promise.withResolvers();
  const listSessions = t.mock.fn(async () => ({ sessions: [online] }));
  listSessions.mock.mockImplementationOnce(() => old.promise);
  const store = setup(t, { listSessions });
  store.ready = true;
  const enabled = shallowRef(true);
  const scope = effectScope();
  t.after(() => scope.stop());
  const polling = scope.run(() => useSessionPolling(store, () => enabled.value));
  enabled.value = false;
  await nextTick();
  enabled.value = true;
  const confirming = polling.waitForList(identity);
  await nextTick();
  old.resolve({ sessions: [] });
  await confirming;
  assert.equal(listSessions.mock.callCount(), 2);
  assert.equal(store.error, '');
  assert.equal(store.notice, connectedNotice(identity.accountName));
});

test('a failed verification keeps the list error and cannot confirm a cached identity', async t => {
  const store = setup(t, { async listSessions() { throw new Error('read failed'); } });
  store.ready = true;
  store.sessions = [online];
  const enabled = shallowRef(false);
  const scope = effectScope();
  t.after(() => scope.stop());
  const polling = scope.run(() => useSessionPolling(store, () => enabled.value));
  enabled.value = true;
  await polling.waitForList(identity);
  assert.equal(store.error, 'read failed');
  assert.equal(store.notice, '');
});

test('reply diagnostics describe known reasons and never display raw server strings', async () => {
  const { replyReasonLabel } = await import('../src/renderer/resources/sessionHealth.ts');
  assert.equal(replyReasonLabel('missing'), 'Сообщение недоступно');
  assert.equal(replyReasonLabel('transient'), 'Временный сбой');
  assert.equal(replyReasonLabel('unknown'), 'Причина не записана');
  assert.equal(replyReasonLabel('secret'), 'Причина не записана');
});
