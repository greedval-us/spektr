import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { effectScope, shallowRef } from 'vue';
import { useMatchesStore } from '../src/renderer/stores/matches.js';
import { useWorkspaceScope } from '../src/renderer/workspace/useWorkspaceScope.js';

function setup(t, listMatches) {
  setActivePinia(createPinia());
  globalThis.window = { spektrTelegram: { listMatches } };
  t.after(() => { delete globalThis.window; });
  return useMatchesStore();
}

const page = (id, nextBeforeId = '') => ({ items: [{ id }], nextBeforeId, collections: ['Новости'] });

test('polls keep the history cursor while changing filters restarts the feed with all server filters', async t => {
  const requests = [];
  const store = setup(t, async request => {
    requests.push(request);
    return request.beforeId ? page('8') : page('10', '9');
  });
  await store.readPage();
  await store.readPage('next');
  await store.readPage();
  assert.deepEqual(requests.map(request => request.beforeId), ['', '9', '9']);
  assert.equal(store.pageNumber, 2);
  assert.equal(store.items[0].id, '8');
  await store.readPage('previous');
  assert.equal(store.pageNumber, 1);
  await store.readPage('next');
  const filters = { search: 'доклад', kind: 'comment', collection: 'Новости', minPriority: '0' };
  store.setFilters(filters);
  assert.deepEqual(store.items, []);
  await store.readPage();
  assert.deepEqual(requests.at(-1), { ...filters, beforeId: '', limit: requests[0].limit });
  assert.equal(store.pageNumber, 1);
});

test('filters invalidate late replies and transient errors preserve the last matching page', async t => {
  const original = Promise.withResolvers();
  let reply = original.promise;
  const store = setup(t, () => reply);
  const oldRead = store.readPage();
  store.setFilters({ search: 'новое' });
  reply = Promise.resolve(page('12'));
  await store.readPage();
  original.resolve(page('1'));
  await oldRead;
  assert.deepEqual(store.items, [{ id: '12' }]);
  reply = Promise.reject(new Error('Нет сети'));
  await assert.rejects(store.readPage(), /Нет сети/);
  assert.deepEqual(store.items, [{ id: '12' }]);
  reply = Promise.resolve(page('13'));
  await store.readPage();
  assert.equal(store.items[0].id, '13');
  assert.equal(store.loading, false);
});

test('changing server during a read clears the filters, history and collections', async t => {
  const old = Promise.withResolvers();
  let reply = Promise.resolve(page('12', '9'));
  const store = setup(t, () => reply);
  const scope = effectScope();
  const access = shallowRef({ ip: 'server-a', port: 1234, configured: true });
  scope.run(() => useWorkspaceScope(() => access.value));
  t.after(() => scope.stop());
  store.setFilters({ collection: 'Новости' });
  await store.readPage();
  reply = old.promise;
  const reading = store.readPage('next');
  access.value = { ...access.value, ip: 'server-b' };
  old.reject(new Error('Старый сервер'));
  await reading;
  assert.equal(store.filters.collection, '');
  assert.deepEqual(store.collections, []);
  assert.deepEqual(store.items, []);
  assert.equal(store.pageNumber, 1);
  assert.equal(store.loaded, false);
});

test('global unread count survives filters and late polls cannot undo acknowledged views', async t => {
  const rows = ['11', '12', '13'].map(id => ({ id, viewed: id === '13' }));
  const listReply = { ...page('11'), items: rows };
  const store = setup(t, async () => listReply);
  const api = window.spektrTelegram;
  api.getMatchUnreadCount = async () => ({ count: '9007199254740993' });
  await store.readUnreadCount();
  store.setFilters({ kind: 'comment' });
  assert.equal(store.unreadCount, '9007199254740993');
  await store.readPage();

  const staleCount = Promise.withResolvers();
  api.getMatchUnreadCount = () => staleCount.promise;
  const countRead = store.readUnreadCount();
  const staleList = Promise.withResolvers();
  api.listMatches = () => staleList.promise;
  const listRead = store.readPage();
  const firstWrite = Promise.withResolvers();
  const batches = [];
  api.markMatchesViewed = ({ ids }) => {
    batches.push(ids);
    return batches.length === 1 ? firstWrite.promise : Promise.resolve({ count: '92' });
  };
  const marking = store.markVisible(['11', '13', '999']);
  await store.markVisible(['11', '12', '12']);
  assert.deepEqual(batches, [['11']]);
  firstWrite.resolve({ count: '93' });
  await marking;
  assert.deepEqual(batches, [['11'], ['12']]);
  staleList.resolve(listReply);
  staleCount.resolve({ count: '94' });
  await Promise.all([countRead, listRead]);
  assert.equal(store.unreadCount, '92');
  assert.ok(store.items.every(item => item.viewed));
});

test('a previous endpoint cannot mark rows or overwrite counts on the current endpoint', async t => {
  const store = setup(t, async () => ({ ...page('7'), items: [{ id: '7', viewed: false }] }));
  const api = window.spektrTelegram;
  const oldCount = Promise.withResolvers();
  const oldWrite = Promise.withResolvers();
  api.getMatchUnreadCount = () => oldCount.promise;
  api.markMatchesViewed = () => oldWrite.promise;
  const counting = store.readUnreadCount();
  await store.readPage();
  const marking = store.markVisible(['7']);
  store.reset();
  assert.equal(store.unreadCount, null);
  api.getMatchUnreadCount = async () => ({ count: '4' });
  await store.readUnreadCount();
  await store.readPage();
  oldWrite.resolve({ count: '1' });
  oldCount.resolve({ count: '2' });
  await Promise.all([counting, marking]);
  assert.equal(store.unreadCount, '4');
  assert.equal(store.items[0].viewed, false);
  api.markMatchesViewed = async () => { throw Error('UNIMPLEMENTED'); };
  await store.markVisible(['7']);
  assert.equal(store.items[0].viewed, false);
  api.markMatchesViewed = async () => ({ count: '3' });
  await store.markVisible(['7']);
  assert.equal(store.unreadCount, '3');
});
