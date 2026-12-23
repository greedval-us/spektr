import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { effectScope, shallowRef } from 'vue';
import { telegramPages } from '../src/shared/contracts/limits.js';
import { useDirectoryPage } from '../src/renderer/shared/directoryPage.ts';
import { useRulesStore } from '../src/renderer/features/rules/stores/rules.ts';
import { useWorkspaceScope } from '../src/renderer/useWorkspaceScope.ts';

function setup(t, api) {
  globalThis.window = { spektrTelegram: api };
  setActivePinia(createPinia());
  const access = shallowRef({ ip: 'a', port: 50051, healthPort: 3000, tls: true, configured: true });
  const scope = effectScope();
  scope.run(() => useWorkspaceScope(() => access.value));
  t.after(() => { scope.stop(); delete globalThis.window; });
  return { access, store: useRulesStore() };
}

const existing = { kind: 'phrase', id: '42', version: '8', value: 'topic', comment: '', priority: 1, collectionId: '' };

test('a rule draft survives a temporary outage with its original identity and never follows a different server', t => {
  const { access, store } = setup(t, {});
  store.beginDraft(existing);
  store.editDraft({ ...existing, comment: 'unsaved' });
  access.value = { ...access.value, configured: false };
  access.value = { ...access.value, configured: true };
  assert.equal(store.draft.fields.comment, 'unsaved');
  assert.equal(store.draft.original.version, '8');
  assert.equal(store.draft.original.comment, '');
  access.value = { ...access.value, port: 50052 };
  assert.equal(store.draft, null);
  store.beginDraft(null);
  store.discardDraft();
  assert.equal(store.draft, null);
});

test('catalog paging follows a cursor and restarts at the first page after an external edit', async t => {
  const requests = [];
  const { store } = setup(t, { async listRules(input) {
    requests.push(input);
    if (input.cursor === 'stale') throw Object.assign(new Error('conflict'), { code: 'ABORTED' });
    return { rules: [existing], collections: [], total: 3, nextCursor: input.cursor ? 'stale' : 'key' };
  } });
  await store.read({ size: 1 });
  await store.read({ start: 1 });
  await store.read({ start: 2 });
  assert.deepEqual(requests.map(r => r.cursor), ['', 'key', 'stale', '']);
  assert.equal(store.page, 1);
  assert.equal(store.loaded, true);
});

test('a legacy server keeps offset navigation when it does not return a cursor', async t => {
  const requests = [];
  const { store } = setup(t, { async listRules(input) {
    requests.push(input);
    return { rules: [existing], collections: [], total: 3 };
  } });
  await store.read({ size: 1 });
  await store.read({ start: 1 });
  assert.deepEqual(requests[1], { offset: 1, limit: 1, collectionId: '' });
});

test('a late save cannot erase or refresh another server’s draft', async t => {
  const write = Promise.withResolvers();
  const { store, access } = setup(t, { saveRule: () => write.promise, listRules: () => assert.fail('stale read') });
  store.beginDraft(existing);
  const saving = store.saveRule(existing);
  access.value = { ...access.value, ip: 'b' };
  store.beginDraft(null);
  write.resolve({});
  assert.equal(await saving, false);
  assert.equal(store.draft.original, null);
});

test('directory search and pagination keep the selected option available on every page', t => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const size = telegramPages.defaultSize;
  const rows = shallowRef(Array.from({ length: size + 1 }, (_, index) => ({ id: String(index), name: 'Группа ' + index })));
  const view = scope.run(() => useDirectoryPage(() => rows.value, { selected: () => '0' }));
  assert.equal(view.visible.value.length, size);
  view.navigate('next');
  assert.deepEqual(view.visible.value.map(row => row.id), ['0', String(size)]);
  view.search.value = 'ГРУППА ' + size;
  assert.equal(view.page.value, 1);
  assert.deepEqual(view.visible.value.map(row => row.id), ['0', String(size)]);
  rows.value = rows.value.slice(0, 3);
  assert.equal(view.visible.value.length, 3);
  assert.equal(view.search.value, '');
  rows.value = Array.from({ length: 7 }, (_, index) => ({ id: String(index), name: 'Group ' + index }));
  view.search.value = 'group 6';
  assert.deepEqual(view.visible.value.map(row => row.id), ['0', '6']);
});

test('duplicate-only imports retain the visible page and new rules refresh the catalog', async t => {
  const requests = [];
  let added = 0;
  const { store } = setup(t, {
    async listRules(input) {
      requests.push(input.cursor);
      return { rules: [existing], collections: [], total: 3, nextCursor: 'next' };
    },
    async importRules() { return { added, duplicates: 1 - added, failedRule: 0, error: '' }; },
  });
  await store.read({ size: 1 });
  await store.read({ start: 1 });
  const input = { rules: [{ kind: existing.kind, value: existing.value, priority: 1 }] };
  await store.importRules(input);
  assert.equal(store.page, 2);
  assert.deepEqual(requests, ['', 'next']);
  added = 1;
  await store.importRules(input);
  assert.equal(store.page, 1);
  assert.deepEqual(requests, ['', 'next', '']);
});
