import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createPinia, setActivePinia } from 'pinia';
import { effectScope, shallowRef } from 'vue';
import { workspacePolling } from '../src/renderer/config/workspace.js';
import { useSessionsStore } from '../src/renderer/features/sessions/stores/sessions.ts';
import { useSessionTargetsStore } from '../src/renderer/features/targets/stores/sessionTargets.ts';
import { useTargetImportStore } from '../src/renderer/features/targets/stores/targetImport.ts';
import { useQueueSelection } from '../src/renderer/features/targets/useQueueSelection.ts';
import { useTargetQueueStore } from '../src/renderer/features/targets/stores/targetQueue.ts';
import { createPagePolling } from '../src/renderer/shared/pagePolling.ts';
import { useChatSelection } from '../src/renderer/features/capture/useChatSelection.ts';
import { useWorkspaceScope } from '../src/renderer/useWorkspaceScope.ts';

function workspace(t, api) {
  const scope = effectScope();
  const access = shallowRef({ ip: 'server-a', healthPort: 3000, port: 50051, tls: true, configured: true });
  globalThis.window = { spektrTelegram: api };
  setActivePinia(createPinia());
  scope.run(() => useWorkspaceScope(() => access.value));
  t.after(() => { scope.stop(); delete globalThis.window; });
  return access;
}

test('switching servers during requests discards old lists and isolates the new import draft', async t => {
  const sessionReply = Promise.withResolvers();
  const queueReply = Promise.withResolvers();
  const importReply = Promise.withResolvers();
  const access = workspace(t, {
    listSessions: () => sessionReply.promise,
    listTargets: () => queueReply.promise,
    addTargets: () => importReply.promise,
  });
  const sessions = useSessionsStore();
  const queue = useTargetQueueStore();
  const form = useTargetImportStore();
  form.draft = '@old';
  const requests = [sessions.refresh(), queue.readPage(), form.submit()];
  access.value = { ...access.value, ip: 'server-b' };
  assert.equal(form.draft, '');
  assert.equal(form.submitting, false);
  form.draft = '@new';
  sessionReply.resolve({ sessions: [{ accountName: 'old' }] });
  queueReply.resolve({ targets: [{ id: '10' }], nextBeforeId: '' });
  importReply.resolve({ remaining: ['@old'] });
  await Promise.all(requests);
  assert.deepEqual(sessions.sessions, []);
  assert.deepEqual(queue.targets, []);
  assert.equal(form.draft, '@new');
  assert.equal(form.result, null);
});

test('losing access clears server records and keeps the draft for the same endpoint', async t => {
  const access = workspace(t, { listSessions: async () => ({ sessions: [{ connected: true, acceptsJoins: true }] }) });
  const form = useTargetImportStore();
  form.draft = '@draft';
  const sessions = useSessionsStore();
  await sessions.refresh();
  assert.equal(sessions.acceptsJoins, true);
  access.value = { ...access.value, configured: false };
  assert.equal(sessions.acceptsJoins, null);
  assert.deepEqual(sessions.sessions, []);
  assert.equal(form.draft, '@draft');
  access.value = { ...access.value, configured: true };
  assert.equal(form.draft, '@draft');
  access.value = { ...access.value, healthPort: 3001 };
  assert.equal(form.draft, '');
});

test('a closing session view cannot clear the page already opened by another session', async t => {
  const old = Promise.withResolvers();
  const reply = { memberships: [{ chatId: 'new' }] };
  workspace(t, { listSessionMemberships: async ({ accountName }) => accountName === 'old' ? old.promise : reply });
  const targets = useSessionTargetsStore();
  const oldPage = targets.reset();
  const readingOld = targets.load('old', 'joined', '');
  targets.reset();
  await targets.load('new', 'joined', '');
  targets.reset(oldPage);
  old.resolve({ memberships: [] });
  await readingOld;
  assert.deepEqual(targets.page, reply);
});

test('a refreshed chat updates capture settings and a replaced account invalidates the card and selection', async t => {
  const chat = { chatId: '-42', title: 'Общая группа' };
  let snapshotUserId = '11';
  let current = chat;
  const pending = Promise.withResolvers();
  workspace(t, {
    listSessionMemberships: async () => ({ snapshotUserId, memberships: [current] }),
    getSessionMembership: () => pending.promise,
  });
  const store = useSessionTargetsStore();
  const refresh = () => store.load('reader', 'joined', '');
  await refresh();
  const scope = effectScope();
  t.after(() => scope.stop());
  const selection = scope.run(() => useChatSelection(() => 'reader', () => store.snapshotUserId, () => 'joined'));
  selection.toggle(chat);
  const reading = store.openDetails('reader', chat);
  current = { ...chat, paused: true, scenarioName: 'Срочное', scenarioId: '3' };
  await refresh();
  assert.deepEqual(store.selectedChat, current);
  selection.configure();
  assert.equal(selection.chosen.value.has(chat.chatId), true);
  assert.deepEqual(selection.selection.value.chatIds, [chat.chatId]);
  snapshotUserId = '22';
  await refresh();
  pending.resolve({ membership: chat });
  await reading;
  assert.equal(store.selectedChat, null);
  assert.equal(store.details, null);
  assert.equal(selection.selection.value, null);
  assert.equal(selection.chosen.value.size, 0);
});

test('a late group detail response cannot replace the card opened for another account', async t => {
  const old = Promise.withResolvers();
  const chat = { chatId: '-42', title: 'Общая группа', kind: 'group' };
  workspace(t, { getSessionMembership: ({ accountName }) =>
    accountName === 'first' ? old.promise : Promise.resolve({ membership: chat, role: 'admin' }) });
  const groups = useSessionTargetsStore();
  const reading = groups.openDetails('first', chat);
  groups.reset();
  await groups.openDetails('second', chat);
  old.resolve({ membership: chat, role: 'member' });
  await reading;
  assert.equal(groups.details.role, 'admin');
  assert.equal(groups.detailsLoading, false);
  assert.equal(groups.detailsError, '');
});

test('changing participation while the queue reads sessions applies the change after the pending read', async t => {
  const reply = Promise.withResolvers();
  const session = { accountName: 'desk', userId: '14', connected: true, acceptsJoins: false };
  let reads = 0;
  workspace(t, {
    listSessions() { ++reads; return reply.promise; },
    setParticipation: async ({ enabled }) => ({ ...session, acceptsJoins: enabled }),
  });
  const sessions = useSessionsStore();
  const first = sessions.refresh();
  const second = sessions.refresh();
  const change = sessions.setParticipation(session, true);
  reply.resolve({ sessions: [session] });
  await Promise.all([first, second, change]);
  assert.equal(reads, 1);
  assert.equal(sessions.acceptsJoins, true);
});

test('a queued participation change cannot move to the replacement session after a poll', async t => {
  const delayed = Promise.withResolvers();
  const first = { accountName: 'test', userId: '11', connected: true, acceptsJoins: false };
  const second = { ...first, userId: '12' };
  let reads = 0;
  const write = t.mock.fn();
  workspace(t, { listSessions: () => ++reads === 1 ? { sessions: [first] } : delayed.promise, setParticipation: write });
  const sessions = useSessionsStore();
  await sessions.refresh();
  const polling = sessions.refresh(undefined, true);
  const update = sessions.setParticipation(first, true);
  delayed.resolve({ sessions: [second] });
  await Promise.all([polling, update]);
  assert.equal(write.mock.callCount(), 0);
  assert.deepEqual(sessions.sessions, [second]);
  assert.match(sessions.error, /аккаунт/i);
});

test('session poll failures reach the scheduler, retain rows and do not discard a queued mutation', async t => {
  const delayed = Promise.withResolvers();
  const session = { accountName: 'test', userId: '42', connected: true, acceptsJoins: false };
  let reads = 0;
  workspace(t, {
    listSessions: async () => ++reads === 1 ? { sessions: [session] } : delayed.promise,
    setParticipation: async ({ enabled }) => ({ ...session, acceptsJoins: enabled }),
  });
  const sessions = useSessionsStore();
  await sessions.refresh();
  const polling = sessions.refresh(undefined, true);
  const update = sessions.setParticipation(session, true);
  delayed.reject(new Error('offline'));
  await assert.rejects(polling, /offline/);
  await update;
  assert.equal(sessions.acceptsJoins, true);
  assert.equal(sessions.busy, false);
});

test('a failed initial session poll delays the next read and resumes the normal interval after recovery', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.document = { visibilityState: 'visible' };
  t.after(() => { delete globalThis.document; });
  let reads = 0;
  workspace(t, { async listSessions() {
    if (!reads++) throw new Error('first read failed');
    return { sessions: [] };
  } });
  const sessions = useSessionsStore();
  const failures = [];
  const polling = createPagePolling(() => sessions.refresh(undefined, true), cause => failures.push(cause.message));
  t.after(polling.stop);
  await polling.refresh();
  assert.deepEqual(failures, ['first read failed']);
  assert.equal(sessions.ready, false);
  assert.equal(sessions.busy, false);
  t.mock.timers.tick(workspacePolling.intervalMs);
  assert.equal(reads, 1);
  t.mock.timers.tick(workspacePolling.intervalMs);
  await setImmediate();
  assert.equal(sessions.ready, true);
  t.mock.timers.tick(workspacePolling.intervalMs);
  assert.equal(reads, 3);
});

test('a read requested after a waiting write runs after that write, even when a read is in flight', async t => {
  const reading = Promise.withResolvers();
  const calls = [];
  const session = { accountName: 'test', userId: '42', connected: true, acceptsJoins: true };
  workspace(t, {
    listSessions() { calls.push('read'); return reading.promise; },
    setParticipation: async request => { calls.push(request); return { ...session, acceptsJoins: false }; },
  });
  const sessions = useSessionsStore();
  const requests = [sessions.refresh(), sessions.setParticipation(session, false), sessions.refresh(), sessions.refresh()];
  reading.resolve({ sessions: [session] });
  await Promise.all(requests);
  assert.deepEqual(calls, ['read', { accountName: 'test', expectedUserId: '42', enabled: false }, 'read']);
});

test('removing an offline session invalidates its queue assignments and keeps the other sessions', async t => {
  const active = { accountName: 'alpha', connected: true, acceptsJoins: false };
  const offline = { accountName: 'archive', connected: false, revision: 'original' };
  let deletions = 0;
  workspace(t, {
    listSessions: async () => ({ sessions: [active, offline] }),
    listTargets: async () => ({ targets: [{ id: '4', accountName: 'archive' }], nextBeforeId: '' }),
    deleteSession: async ({ accountName, expectedRevision }) => {
      assert.equal(accountName, 'archive');
      assert.equal(expectedRevision, offline.revision);
      ++deletions;
      return { accountName, queuedCount: 7, coveredCount: 2, needsInviteCount: 1 };
    },
  });
  const sessions = useSessionsStore();
  const queue = useTargetQueueStore();
  await sessions.refresh();
  await queue.readPage();
  await sessions.deleteSession('alpha');
  assert.equal(deletions, 0, 'A paused but connected session is still active');
  assert.equal(await sessions.deleteSession('archive', offline.revision), true);
  assert.deepEqual(sessions.sessions, [active]);
  assert.deepEqual(queue.targets, []);
  assert.equal(queue.loaded, false);
  assert.match(sessions.notice, /archive.*7.*2.*1/);
  assert.equal(deletions, 1);
});

test('a session that reconnects before its queued deletion cannot be deleted', async t => {
  const refreshed = Promise.withResolvers();
  let deletions = 0;
  workspace(t, {
    listSessions: () => refreshed.promise,
    deleteSession: () => { ++deletions; },
  });
  const sessions = useSessionsStore();
  sessions.sessions = [{ accountName: 'archive', connected: false, revision: 'original' }];
  const reading = sessions.refresh();
  const deleting = sessions.deleteSession('archive', 'original');
  refreshed.resolve({ sessions: [{ accountName: 'archive', connected: true }] });
  await Promise.all([reading, deleting]);
  assert.equal(deletions, 0);
  assert.equal(sessions.sessions[0].connected, true);
  assert.match(sessions.error, /подключена/);
});

test('a queued confirmation is scoped to the offline file shown when the dialog opened', async t => {
  const refreshed = Promise.withResolvers();
  const remove = t.mock.fn();
  workspace(t, { listSessions: () => refreshed.promise, deleteSession: remove });
  const sessions = useSessionsStore();
  const original = { accountName: 'archive', connected: false, userId: '', revision: 'first' };
  sessions.sessions = [original];
  const reading = sessions.refresh();
  const deleting = sessions.deleteSession(original.accountName, original.revision);
  const next = { ...original, revision: 'second' };
  refreshed.resolve({ sessions: [next] });
  await Promise.all([reading, deleting]);
  assert.equal(remove.mock.callCount(), 0);
  assert.match(sessions.error, /изменилась/);
  assert.deepEqual(sessions.sessions, [next]);
  sessions.sessions = [{ accountName: 'archive', connected: false }];
  await sessions.deleteSession('archive');
  assert.equal(remove.mock.callCount(), 0);
  assert.match(sessions.error, /Обновите Spektr Server/);
});

test('a failed or stale deletion response cannot remove a session from the current server', async t => {
  const delayed = Promise.withResolvers();
  const row = { accountName: 'archive', connected: false, revision: 'v1' };
  let fail = true;
  const access = workspace(t, { deleteSession: async () => {
    if (fail) throw new Error('Сервер недоступен');
    return delayed.promise;
  } });
  const sessions = useSessionsStore();
  sessions.sessions = [row];
  await sessions.deleteSession('archive', row.revision);
  assert.match(sessions.error, /недоступен/);
  assert.deepEqual(sessions.sessions, [row]);
  fail = false;
  const deleting = sessions.deleteSession('archive', row.revision);
  access.value = { ...access.value, ip: 'server-b' };
  sessions.sessions = [row];
  delayed.resolve({ accountName: 'archive' });
  await deleting;
  assert.deepEqual(sessions.sessions, [row]);
  assert.equal(sessions.notice, '');
});

test('an accepted invitation invalidates cached queue pages before returning from import', async t => {
  workspace(t, {
    listTargets: async () => ({ targets: [{ id: '7', status: 'needs_invite' }], nextBeforeId: '' }),
    addTargets: async () => ({ accepted: 1, remaining: [] }),
  });
  const queue = useTargetQueueStore();
  await queue.readPage();
  const form = useTargetImportStore();
  form.draft = 'https://t.me/+example';
  await form.submit();
  assert.deepEqual(queue.targets, []);
  assert.equal(queue.loaded, false);
});

test('a completed import invalidates pending reads but keeps a same-server deletion and its error', async t => {
  const imported = Promise.withResolvers();
  const removed = Promise.withResolvers();
  const listed = Promise.withResolvers();
  const remove = t.mock.fn(() => removed.promise);
  workspace(t, { addTargets: () => imported.promise, deleteTarget: remove, listTargets: () => listed.promise });
  const form = useTargetImportStore();
  const queue = useTargetQueueStore();
  form.draft = '@news';
  const pendingImport = form.submit();
  const listing = queue.readPage();
  const deletion = queue.remove({ id: '1' });
  const generation = queue.generation;
  imported.resolve({ accepted: 1, remaining: [] });
  await pendingImport;
  listed.resolve({ targets: [{ id: '1' }], nextBeforeId: '' });
  await listing;
  assert.equal(queue.loaded, false);
  assert.equal(queue.generation, generation);
  assert.equal(queue.changing, true);
  await queue.remove({ id: '2' });
  assert.equal(remove.mock.callCount(), 1);
  removed.reject(new Error('deletion failed'));
  await assert.rejects(deletion, /deletion failed/);
  assert.equal(queue.changing, false);
});

test('removing a session does not discard a successful pending target command', async t => {
  const retry = Promise.withResolvers();
  const account = { accountName: 'archive', revision: '1', connected: false };
  workspace(t, {
    listSessions: async () => ({ sessions: [account] }),
    deleteSession: async () => ({ ...account, queuedCount: 0, coveredCount: 0, needsInviteCount: 0 }),
    retryTarget: () => retry.promise,
  });
  const sessions = useSessionsStore();
  await sessions.refresh();
  const queue = useTargetQueueStore();
  const command = queue.retry('1');
  await sessions.deleteSession(account.accountName, account.revision);
  assert.equal(queue.changing, true);
  retry.resolve({ id: '1', status: 'pending' });
  assert.deepEqual(await command, { id: '1', status: 'pending' });
  assert.equal(queue.loaded, false);
});

test('replacing or navigating a queue page never appends stale rows; empty pages fall back', async t => {
  const pages = [
    { targets: [{ id: '7' }, { id: '5', status: 'needs_invite' }, { id: '4' }], nextBeforeId: '4' },
    { targets: [{ id: '3' }, { id: '2' }], nextBeforeId: '' },
    { targets: [], nextBeforeId: '' },
    { targets: [{ id: '8' }, { id: '7' }, { id: '4' }], nextBeforeId: '4' },
  ];
  const cursors = [];
  workspace(t, { listTargets: async ({ beforeId }) => { cursors.push(beforeId); return pages.shift(); } });
  const queue = useTargetQueueStore();
  await queue.readPage();
  await queue.readPage('next');
  assert.deepEqual(queue.targets.map(row => row.id), ['3', '2']);
  assert.equal(queue.pageNumber, 2);
  await queue.readPage();
  assert.deepEqual(queue.targets.map(row => row.id), ['8', '7', '4']);
  assert.equal(queue.pageNumber, 1);
  assert.deepEqual(cursors, ['', '4', '4', '']);
});

test('deletion awaits server confirmation and a stale retry cannot change the new server', async t => {
  const retry = Promise.withResolvers();
  const calls = [];
  workspace(t, {
    listTargets: async () => ({ targets: [{ id: '21', status: 'joined' }, { id: '22', status: 'failed' }], nextBeforeId: '' }),
    deleteTarget: async request => { calls.push(request); return { id: '21', status: 'removing' }; },
    retryTarget: () => retry.promise,
  });
  const queue = useTargetQueueStore();
  await queue.readPage();
  await queue.remove({ accountName: 'offline', chatId: '-123', expectedUserId: '16' });
  assert.deepEqual(calls, [{ accountName: 'offline', chatId: '-123', expectedUserId: '16' }]);
  assert.equal(queue.targets[0].status, 'removing');
  const prior = queue.retry('22');
  queue.reset();
  retry.resolve({ id: '22', status: 'pending' });
  assert.equal(await prior, undefined);
  assert.deepEqual(queue.targets, []);
  assert.equal(queue.changing, false);
});

test('bulk retry keeps failures and skips healthy rows, removal stops when the server changes', async t => {
  const calls = [];
  const removal = Promise.withResolvers();
  workspace(t, {
    retryTarget: async ({ id }) => {
      calls.push(id);
      if (id === '2') throw new Error('offline');
      return { id, status: 'pending' };
    },
    deleteTarget: request => { calls.push(request); return removal.promise; },
  });
  const queue = useTargetQueueStore();
  const scope = effectScope();
  t.after(() => scope.stop());
  const selection = scope.run(() => useQueueSelection());
  selection.toggle([{ id: '1', status: 'failed' }, { id: '2', status: 'failed' },
    { id: '3', status: 'joined' }, { id: '4', status: 'removing' }], true);
  assert.match(await selection.run('retry'), /offline/);
  assert.deepEqual(calls, ['1', '2']);
  assert.deepEqual([...selection.chosen.value.keys()], ['2', '3']);
  await selection.run('remove');
  assert.equal(calls.length, 2);
  selection.confirming.value = true;
  const running = selection.run('remove');
  queue.reset();
  removal.resolve({ id: '2', status: 'removed' });
  await running;
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2], { id: '2', expectedAccountName: '', expectedChatId: '' });
  assert.equal(selection.chosen.value.size, 0);
});

test('leaving a view stops queued and scheduled polls even when its last request rejects', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const response = Promise.withResolvers();
  let requests = 0;
  const errors = [];
  const poller = createPagePolling(() => {
    ++requests;
    return response.promise;
  }, error => errors.push(error));
  const running = poller.refresh();
  const waiting = poller.refresh();
  poller.stop();
  response.reject(new Error('disconnected'));
  await Promise.all([running, waiting]);
  t.mock.timers.tick(60_000);
  assert.equal(requests, 1);
  assert.deepEqual(errors, []);
});
