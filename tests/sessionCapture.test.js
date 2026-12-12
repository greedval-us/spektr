import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createPinia, setActivePinia } from 'pinia';
import { effectScope, nextTick, ref } from 'vue';
import { workspacePolling } from '../src/renderer/config/workspace.js';
import { DesktopError } from '../src/renderer/api/desktop.ts';
import { useSessionTargetsStore } from '../src/renderer/features/targets/stores/sessionTargets.ts';
import { useSessionsStore } from '../src/renderer/features/sessions/stores/sessions.ts';
import { useSessionDialogs } from '../src/renderer/features/sessions/useSessionDialogs.ts';
import { useSessionPolling } from '../src/renderer/features/sessions/useSessionPolling.ts';
import { useSessionTargetPages } from '../src/renderer/features/targets/useSessionTargetPages.ts';
import { useChatSelection } from '../src/renderer/features/capture/useChatSelection.ts';
import { useCaptureForm } from '../src/renderer/features/capture/useCaptureForm.ts';
import { useCaptureScenarios } from '../src/renderer/features/capture/useCaptureScenarios.ts';
import { captureChanges, captureDefaults } from '../src/renderer/features/capture/captureSettings.ts';

const first = { chatId: '-101', title: 'Первый чат' };
const second = { chatId: '-102', title: 'Второй чат' };
const request = { accountName: 'reader', userId: '11', chatIds: [first.chatId, second.chatId] };

function workspace(t, api) {
  const scope = effectScope();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.document = { visibilityState: 'visible' };
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    spektrTelegram: api,
  };
  setActivePinia(createPinia());
  t.after(() => { scope.stop(); delete globalThis.window; delete globalThis.document; });
  return scope;
}

test('a pending search can replace the list without cancelling a newly opened card', async t => {
  const details = Promise.withResolvers();
  let snapshotUserId = '11';
  const scope = workspace(t, {
    getSessionMembership: () => details.promise,
    listSessionMemberships: async ({ search }) => ({ snapshotUserId, memberships: search ? [second] : [first] }),
  });
  const store = useSessionTargetsStore();
  const view = scope.run(() => useSessionTargetPages(() => 'reader', store, assert.fail));
  await setImmediate();
  view.search.value = 'Второй';
  await nextTick();
  const reading = store.openDetails('reader', first);
  t.mock.timers.tick(workspacePolling.searchDelayMs);
  await setImmediate();
  assert.deepEqual(store.page.memberships, [second]);
  assert.deepEqual(store.selectedChat, first);
  details.resolve({ membership: first });
  await reading;
  assert.deepEqual(store.details.membership, first);
  snapshotUserId = '22';
  view.filter.value = 'group';
  await setImmediate();
  assert.equal(store.selectedChat, null);
  assert.equal(store.details, null);
});

test('cards and the bulk editor pause membership polling and return with one fresh page', async t => {
  const calls = [];
  const scope = workspace(t, {
    getSessionMembership: async () => ({ membership: first }),
    listSessionMemberships: async ({ refresh }) => {
      calls.push(refresh);
      return { snapshotUserId: '11', memberships: [first] };
    },
  });
  const store = useSessionTargetsStore();
  const selection = ref(null);
  const view = scope.run(() => useSessionTargetPages(() => 'reader', store, assert.fail, { selection }));
  const tick = async () => {
    await nextTick();
    t.mock.timers.tick(workspacePolling.intervalMs);
    await setImmediate();
  };
  await setImmediate();
  const rows = store.page;
  await store.openDetails('reader', first);
  await tick();
  selection.value = request;
  await tick();
  selection.value = null;
  await tick();
  assert.deepEqual(calls, [false]);
  assert.equal(store.page, rows);
  assert.equal(store.selectedChat, first);
  view.refreshPage();
  store.closeDetails();
  await setImmediate();
  assert.deepEqual(calls, [false, true]);
  selection.value = request;
  await tick();
  assert.deepEqual(calls, [false, true]);
  selection.value = null;
  await setImmediate();
  assert.deepEqual(calls, [false, true, false]);
  await tick();
  assert.deepEqual(calls, [false, true, false, false]);
});

test('a replaced account closes the dialog while membership polling is paused', async t => {
  let userId = '11';
  const list = t.mock.fn(async () => ({ snapshotUserId: userId, memberships: [first] }));
  const scope = workspace(t, {
    listSessions: async () => ({ sessions: [{ accountName: 'reader', userId }] }),
    listSessionMemberships: list,
    getSessionMembership: async () => ({ membership: first }),
  });
  const sessions = useSessionsStore();
  const store = useSessionTargetsStore();
  const focus = t.mock.fn();
  const { dialog, openDialog } = scope.run(() => useSessionDialogs(() => sessions.sessions, ref(null)));
  scope.run(() => useSessionPolling(sessions, () => true));
  await setImmediate();
  openDialog('groups', sessions.sessions[0], { isConnected: true, focus });
  scope.run(() => useSessionTargetPages(() => 'reader', store, assert.fail));
  await setImmediate();
  await store.openDetails('reader', first);
  userId = '22';
  t.mock.timers.tick(workspacePolling.intervalMs);
  await setImmediate();
  assert.equal(list.mock.callCount(), 1);
  assert.equal(dialog.value, null);
  assert.equal(focus.mock.callCount(), 1);
});

test('filters and pagination preserve selected IDs, while a new identity invalidates the editor', async t => {
  let snapshotUserId = '11';
  const scope = workspace(t, {
    listSessionMemberships: async ({ beforeId }) => ({ snapshotUserId, memberships: beforeId ? [second] : [first] }),
  });
  const store = useSessionTargetsStore();
  const bulk = scope.run(() => useChatSelection(() => 'reader', () => store.snapshotUserId, () => 'joined'));
  await store.load('reader', 'joined', '');
  bulk.toggle(first);
  store.resetPage();
  await store.load('reader', 'joined', first.chatId, false, 6, { kind: 'group' });
  bulk.toggle(second);
  bulk.configure();
  assert.deepEqual(bulk.selection.value, request);
  bulk.reconcile([second]);
  assert.deepEqual([...bulk.chosen.value], [second.chatId]);
  snapshotUserId = '22';
  await store.load('reader', 'joined', '');
  assert.equal(bulk.selection.value, null);
  assert.equal(bulk.chosen.value.size, 0);
});

async function openForm(t, api, isCurrent = () => true) {
  const scope = workspace(t, {
    listCaptureScenarios: async () => ({ scenarios: [{ id: '3', version: '1' }, { id: '9', version: '2' }], collections: [] }),
    ...api,
  });
  const applied = [];
  const updates = [];
  const form = scope.run(() => useCaptureForm(request, {
    isCurrent, onUpdate: rows => updates.push(rows), onApplied: count => applied.push(count),
  }));
  await setImmediate();
  return { form, applied, updates, scope };
}

test('fresh reads include off-page chats, detect external edits and preserve the draft through review', async t => {
  let memberships = [second, { ...first, paused: true }];
  const writes = [];
  const { form, applied, updates } = await openForm(t, {
    getChatCapture: async input => { assert.deepEqual(input, request); return { memberships }; },
    setChatCapture: async input => writes.push(input),
  });
  assert.equal(form.mode.value, 'keep');
  assert.deepEqual(updates[0].map(chat => chat.chatId), request.chatIds);
  form.scenarioId.value = '9';
  memberships = [{ ...first, scenarioId: '4' }, second];
  t.mock.timers.tick(workspacePolling.intervalMs);
  await setImmediate();
  assert.equal(form.scenarioId.value, '9');
  assert.equal(form.mode.value, 'active');
  assert.ok(form.review.value);
  await form.apply();
  assert.deepEqual(writes, []);
  form.acknowledge();
  await form.apply();
  assert.deepEqual(writes, [{ ...request, scenarioId: '9', expectedScenarioVersion: '2', expected: [
    { chatId: first.chatId, paused: false, scenarioId: '4' },
    { chatId: second.chatId, paused: false, scenarioId: '' },
  ] }]);
  assert.deepEqual(applied, [2]);
});

test('a changed candidate scenario requires review before the client can assign its new version', async t => {
  let current = { id: '3', version: '1', minPriority: 7, collectionId: '1' };
  const writes = [];
  const { form, applied } = await openForm(t, {
    getChatCapture: async () => ({ memberships: [first, second] }),
    listCaptureScenarios: async () => ({ scenarios: [current], collections: [] }),
    setChatCapture: async input => {
      writes.push(input);
      if (input.expectedScenarioVersion !== current.version) throw new Error('Версия изменилась');
    },
  });
  form.scenarioId.value = '3';
  form.mode.value = 'paused';
  current = { ...current, version: '2', minPriority: 0 };
  await form.apply();
  assert.equal(writes[0].expectedScenarioVersion, '1');
  assert.deepEqual(applied, []);
  assert.equal(form.scenarios.selected.value.minPriority, 0);
  assert.ok(form.review.value);
  await form.apply();
  assert.equal(writes.length, 1);
  form.acknowledge();
  await form.apply();
  assert.equal(writes[1].expectedScenarioVersion, '2');
  assert.equal(writes[1].paused, true);
  assert.deepEqual(applied, [2]);
});

test('a catalog poll never silently upgrades a scenario chosen for a mixed selection', async t => {
  let version = '1';
  const writes = [];
  const { form } = await openForm(t, {
    getChatCapture: async () => ({ memberships: [{ ...first, scenarioId: '3', scenarioVersion: version }, second] }),
    listCaptureScenarios: async () => ({ scenarios: [{ id: '3', version }], collections: [] }),
    setChatCapture: async input => writes.push(input.expectedScenarioVersion),
  });
  form.scenarioId.value = '3';
  assert.equal(form.canApply.value, true);
  version = '2';
  t.mock.timers.tick(workspacePolling.intervalMs);
  await setImmediate();
  assert.equal(form.scenarios.selected.value.version, '2');
  assert.ok(form.review.value);
  await form.apply();
  assert.deepEqual(writes, []);
  form.acknowledge();
  await form.apply();
  assert.deepEqual(writes, ['2']);
});

test('a failed chat recheck cannot bypass scenario review after a write conflict', async t => {
  let version = '1', reads = 0;
  const writes = [];
  const { form } = await openForm(t, {
    getChatCapture: async () => {
      if (++reads === 3) throw new Error('recheck failed');
      return { memberships: [first, second] };
    },
    listCaptureScenarios: async () => ({ scenarios: [{ id: '3', version }], collections: [] }),
    setChatCapture: async input => {
      writes.push(input.expectedScenarioVersion);
      if (input.expectedScenarioVersion !== version) throw new DesktopError('conflict', 'ABORTED');
    },
  });
  form.scenarioId.value = '3';
  version = '2';
  await form.apply();
  assert.equal(form.error.value, 'recheck failed');
  assert.ok(form.review.value);
  await form.apply();
  assert.deepEqual(writes, ['1']);
  form.acknowledge();
  await form.apply();
  assert.deepEqual(writes, ['1', '2']);
});

test('an unversioned scenario cannot be assigned, but removing a scenario requires no version', async t => {
  const writes = [];
  const { form, applied } = await openForm(t, {
    getChatCapture: async () => ({ memberships: [first, second].map(row => ({ ...row, scenarioId: '3' })) }),
    listCaptureScenarios: async () => ({ scenarios: [{ id: '3' }, { id: '4' }], collections: [] }),
    setChatCapture: async input => writes.push(input),
  });
  form.scenarioId.value = '4';
  await form.apply();
  assert.ok(form.submitError.value);
  assert.deepEqual(writes, []);
  form.scenarioId.value = '';
  await form.apply();
  assert.equal(writes[0].scenarioId, '');
  assert.equal(Object.hasOwn(writes[0], 'expectedScenarioVersion'), false);
  assert.deepEqual(applied, [2]);
});

test('a departure discovered immediately before applying requires review and excludes only that chat', async t => {
  let memberships = [first, second];
  const writes = [];
  const { form, updates, applied } = await openForm(t, {
    getChatCapture: async () => ({ memberships }),
    setChatCapture: async input => writes.push(input),
  });
  form.mode.value = 'paused';
  memberships = [second];
  await form.apply();
  assert.deepEqual(updates.at(-1), [second]);
  assert.ok(form.review.value);
  assert.deepEqual(writes, []);
  form.acknowledge();
  await form.apply();
  assert.deepEqual(writes, [{ ...request, chatIds: [second.chatId], paused: true,
    expected: [{ chatId: second.chatId, paused: false, scenarioId: '' }] }]);
  assert.deepEqual(applied, [1]);
});

test('a late preflight read after leaving the editor cannot submit the previous selection', async t => {
  const pending = Promise.withResolvers();
  let reads = 0;
  const { scope, form, updates } = await openForm(t, {
    getChatCapture: async () => ++reads === 1 ? { memberships: [first, second] } : pending.promise,
    setChatCapture: assert.fail,
  });
  form.mode.value = 'paused';
  const applying = form.apply();
  scope.stop();
  pending.resolve({ memberships: [first, second] });
  await applying;
  assert.equal(updates.length, 1);
});

test('an identity switch invalidates a pending preflight even before the view unmounts', async t => {
  let current = request;
  let reads = 0;
  const pending = Promise.withResolvers();
  const { form, updates, applied } = await openForm(t, {
    getChatCapture: async () => ++reads === 1 ? { memberships: [first, second] } : pending.promise,
    setChatCapture: assert.fail,
  }, target => current === target);
  form.mode.value = 'paused';
  const applying = form.apply();
  current = null;
  pending.resolve({ memberships: [first, second] });
  await applying;
  assert.equal(updates.length, 1);
  assert.equal(form.submitError.value, '');
  assert.deepEqual(applied, []);
});

test('capture patches distinguish keeping mixed settings, enabling capture and clearing a scenario', () => {
  const mixed = captureDefaults([first, { ...second, paused: true, scenarioId: '8' }]);
  assert.deepEqual(captureChanges(mixed, 'keep', 'keep'), {});
  assert.deepEqual(captureChanges(mixed, 'active', ''), { paused: false, scenarioId: '' });
  assert.deepEqual(captureChanges(mixed, 'keep', '9'), { scenarioId: '9' });
});

test('a write conflict rechecks the server, retains the draft and never retries the write automatically', async t => {
  let writes = 0;
  let memberships = [first, second];
  const { form, applied } = await openForm(t, {
    getChatCapture: async () => ({ memberships }),
    setChatCapture: async () => {
      ++writes;
      memberships = [first, { ...second, paused: true }];
      throw new Error('Настройки устарели');
    },
  });
  form.scenarioId.value = '3';
  await form.apply();
  assert.ok(form.review.value);
  assert.equal(form.submitError.value, 'Настройки устарели');
  assert.equal(form.mode.value, 'keep');
  assert.equal(form.scenarioId.value, '3');
  assert.deepEqual(applied, []);
  t.mock.timers.tick(workspacePolling.intervalMs);
  await setImmediate();
  assert.equal(writes, 1);
});

test('capture rejects invalid writes without extra reads but rechecks conflicts and uncertain outcomes', async t => {
  const getChatCapture = t.mock.fn(async () => ({ memberships: [first, second] }));
  const listCaptureScenarios = t.mock.fn(async () => ({ scenarios: [{ id: '3', version: '1' }], collections: [] }));
  let code = 'INVALID_ARGUMENT';
  const { form, applied } = await openForm(t, {
    getChatCapture, listCaptureScenarios, setChatCapture: async () => { throw new DesktopError('failed', code); },
  });
  form.scenarioId.value = '3';
  for (const [status, reads, catalogs] of [
    ['INVALID_ARGUMENT', 2, 1], ['PERMISSION_DENIED', 3, 1], ['ABORTED', 5, 2], ['DEADLINE_EXCEEDED', 7, 3],
  ]) {
    code = status;
    await form.apply();
    assert.equal(form.submitError.value, 'failed');
    assert.equal(getChatCapture.mock.callCount(), reads);
    assert.equal(listCaptureScenarios.mock.callCount(), catalogs);
  }
  assert.deepEqual(applied, []);
});

test('empty selections stop polling, and failed reads never trigger a capture write', async t => {
  let reads = 0;
  const { form, updates } = await openForm(t, {
    getChatCapture: async () => {
      ++reads;
      if (reads === 1) return { memberships: [first, second] };
      if (reads === 2) throw new Error('offline');
      return { memberships: [] };
    },
    setChatCapture: assert.fail,
  });
  form.mode.value = 'paused';
  await form.apply();
  assert.equal(form.error.value, 'offline');
  assert.equal(form.mode.value, 'paused');
  await form.retry();
  assert.equal(form.canApply.value, false);
  assert.deepEqual(updates.at(-1), []);
  t.mock.timers.tick(workspacePolling.maxDelayMs);
  await setImmediate();
  assert.equal(reads, 3);
});

test('a remote threshold change refreshes the summary without replacing an open draft', async t => {
  let item = { id: '7', version: '1', name: 'News', collectionId: '5', minPriority: 1, usageCount: 1 };
  const list = t.mock.fn(async () => ({ scenarios: [item], collections: [] }));
  const scope = workspace(t, { listCaptureScenarios: list });
  const rows = ref([{ ...first, scenarioId: '7', scenarioVersion: '1' }]);
  const catalog = scope.run(() => useCaptureScenarios(ref('7'), ref({ scenarioId: '7' }), rows));
  await setImmediate();
  rows.value = [...rows.value];
  await setImmediate();
  assert.equal(list.mock.callCount(), 1);
  item = { ...item, version: '2', minPriority: 9 };
  rows.value = [{ ...first, scenarioId: '7', scenarioVersion: '2' }];
  await setImmediate();
  assert.equal(catalog.selected.value.minPriority, 9);
  catalog.edit(catalog.selected.value);
  item = { ...item, version: '3', minPriority: 10 };
  rows.value = [{ ...first, scenarioId: '7', scenarioVersion: '3' }];
  await setImmediate();
  assert.equal(catalog.editing.value.item.version, '2');
});

test('scenario conflicts keep the edited revision until an explicit reload, then use the new version for writes', async t => {
  const item = { id: '7', version: '10', name: 'Новости', collectionId: '5', minPriority: 1, usageCount: 0 };
  let latest = item;
  const saves = [];
  const deletes = [];
  const scope = workspace(t, {
    listCaptureScenarios: async () => ({ scenarios: [latest], collections: [] }),
    saveCaptureScenario: async input => {
      saves.push(input);
      if (input.version !== latest.version) throw new Error('Конфликт версий');
      return { ...input, version: '12' };
    },
    deleteCaptureScenario: async input => deletes.push(input),
  });
  const selected = ref('7');
  const scenarios = scope.run(() => useCaptureScenarios(selected, ref({ scenarioId: '' })));
  await setImmediate();
  scenarios.edit(item);
  latest = { ...item, version: '11', name: 'Обновлено' };
  const draft = { name: 'Важное', collectionId: '5', minPriority: 2 };
  await scenarios.save(draft);
  assert.equal(scenarios.error.value, 'Конфликт версий');
  assert.equal(scenarios.editing.value.item.version, '10');
  assert.deepEqual(saves, [{ ...draft, id: '7', version: '10' }]);
  await scenarios.reload();
  assert.equal(scenarios.editing.value.item.name, 'Обновлено');
  await scenarios.save(draft);
  assert.deepEqual(saves.at(-1), { ...draft, id: '7', version: '11' });
  assert.equal(scenarios.editing.value, null);
  await scenarios.remove();
  assert.deepEqual(deletes, [{ id: '7', version: '12' }]);
  assert.equal(selected.value, '');
});
