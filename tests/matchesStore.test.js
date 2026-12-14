import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, setActivePinia } from 'pinia';
import { effectScope, shallowRef } from 'vue';
import { useMatchesStore } from '../src/renderer/features/matches/stores/matches.ts';
import { useWorkspaceScope } from '../src/renderer/useWorkspaceScope.ts';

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
  const newRead = store.readPage();
  original.resolve(page('1'));
  await Promise.all([oldRead, newRead]);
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

test('marks visible rows accumulated across feed pages in batches of at most 100 IDs', async t => {
  const ids = Array.from({ length: 102 }, (_, i) => String(102 - i));
  const store = setup(t, async ({ beforeId, limit }) => {
    const start = beforeId ? ids.indexOf(beforeId) + 1 : 0;
    const pageIds = ids.slice(start, start + limit);
    return { items: pageIds.map(id => ({ id, viewed: false })), collections: [],
      nextBeforeId: start + limit < ids.length ? pageIds.at(-1) : '' };
  });
  const firstWrite = Promise.withResolvers();
  const batches = [];
  window.spektrTelegram.markMatchesViewed = ({ ids }) => {
    batches.push(ids);
    return batches.length === 1 ? firstWrite.promise : Promise.resolve({ count: '0' });
  };
  await store.readPage();
  const marking = store.markVisible([ids[0]]);
  await store.markVisible(store.items.map(item => item.id));
  while (store.nextBeforeId) {
    await store.readPage('next');
    await store.markVisible(store.items.map(item => item.id));
  }
  firstWrite.resolve({ count: '101' });
  await marking;
  assert.deepEqual(batches, [[ids[0]], ids.slice(1, 101), [ids[101]]]);
  assert.ok(store.items.every(item => item.viewed));
});

test('changing filters discards queued rows and merges the active acknowledgement into the new page', async t => {
  const rows = ['1', '2'].map(id => ({ id, viewed: false }));
  const filteredPage = Promise.withResolvers();
  const store = setup(t, ({ kind }) => kind ? filteredPage.promise : { ...page('1'), items: rows });
  const firstWrite = Promise.withResolvers();
  const batches = [];
  window.spektrTelegram.markMatchesViewed = ({ ids }) => {
    batches.push(ids);
    return firstWrite.promise;
  };
  await store.readPage();
  const marking = store.markVisible(['1']);
  await store.markVisible(['2']);
  store.setFilters({ kind: 'comment' });
  const reading = store.readPage();
  firstWrite.resolve({ count: '1' });
  await marking;
  filteredPage.resolve({ ...page('1'), items: rows });
  await reading;
  assert.equal(store.unreadCount, '1');
  assert.deepEqual(batches, [['1']]);
  assert.deepEqual(store.items.map(item => item.viewed), [true, false]);
});

test('unchanged rows share references, while updated text and reasons refresh the row', async t => {
  const row = { id: '9', text: 'abc', reasons: [{ kind: 'phrase', value: 'a', priority: 1 }] };
  const store = setup(t, async () => ({ ...page('9'), items: [structuredClone(row)] }));
  await store.readPage();
  const original = store.items[0];
  const collections = store.collections;
  await store.readPage();
  assert.equal(store.items[0], original);
  assert.equal(store.collections, collections);
  row.reasons[0].priority++;
  await store.readPage();
  assert.notEqual(store.items[0], original);
  assert.equal(store.items[0].reasons[0].priority, 2);
  row.text = 'new';
  await store.readPage();
  assert.equal(store.items[0].text, 'new');
});

test('a burst of filters runs only the last queued query after the previous request settles', async t => {
  const active = Promise.withResolvers();
  const requested = [];
  const store = setup(t, ({ search }) => {
    requested.push(search);
    return search === '' ? active.promise : Promise.resolve(page(search));
  });
  const reads = [store.readPage()];
  for (const search of ['f', 'fo', 'foo']) {
    store.setFilters({ search });
    reads.push(store.readPage());
  }
  assert.deepEqual(requested, ['']);
  active.reject(new Error('superseded request'));
  await Promise.all(reads);
  assert.deepEqual(requested, ['', 'foo']);
  assert.equal(store.items[0].id, 'foo');
  assert.equal(store.loading, false);
});

test('sorting restarts the feed and polls retain the order and compound cursor', async t => {
  const calls = [];
  const cursor = JSON.stringify(['9007199254740993', '8']);
  const store = setup(t, async query => {
    calls.push(query);
    return page('9', cursor);
  });
  store.setFilters({ sortBy: 'priority', ascending: true });
  await store.readPage();
  await store.readPage('next');
  await store.readPage();
  assert.deepEqual(calls.map(q => [q.sortBy, q.ascending, q.beforeId]), [
    ['priority', true, ''], ['priority', true, cursor], ['priority', true, cursor],
  ]);
  store.setFilters({ ascending: false });
  await store.readPage();
  assert.equal(calls.at(-1).beforeId, '');
  assert.equal(calls.at(-1).ascending, false);
});
