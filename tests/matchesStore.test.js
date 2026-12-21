import { DesktopError } from '../src/renderer/api/telegram.ts';
import { defaults } from '../src/renderer/features/matches/review.ts';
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

test('sender tab starts with only the exact sender ID and preserves the source tab', async t => {
  const requests = [];
  const store = setup(t, async request => { requests.push(request); return page('10'); });
  store.setFilters({ search: 'abc', kind: 'comment', unreadOnly: true, collection: 'x', minPriority: '50',
    review: { ...defaults, source: 'restricted', account: 'A', grouping: 'post', thread: 'x' } });
  const source = store.active;
  const original = source.settings();
  const senderId = '9007199254740995';
  store.openSender(senderId, '@name');
  await store.readPage();
  assert.equal(store.tabs.length, 2);
  assert.equal(store.active.title, '@name');
  assert.deepEqual(store.filters, { search: '', kind: '', collection: '', minPriority: '', review: { ...defaults, senderId } });
  assert.equal(requests[0].review.senderId, senderId);
  assert.equal(requests[0].beforeId, '');
  store.close(store.active.id);
  assert.deepEqual(store.active.settings(), original);
});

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
  await store.setRead('13', true);
  await store.setRead('999', true);
  const marking = store.setRead('11', true);
  await store.setRead('11', true);
  await store.setRead('12', true);
  await store.setRead('12', true);
  assert.equal(store.isMarking('11'), true);
  assert.equal(store.isMarking('12'), true);
  assert.equal(store.items[0].viewed, false);
  assert.deepEqual(batches, [['11']]);
  firstWrite.resolve({ count: '93' });
  await marking;
  assert.deepEqual(batches, [['11'], ['12']]);
  staleList.resolve(listReply);
  staleCount.resolve({ count: '94' });
  await Promise.all([countRead, listRead]);
  assert.equal(store.unreadCount, '92');
  assert.ok(store.items.every(item => item.viewed));
  assert.equal(store.readBusy, false);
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
  const marking = store.setRead('7', true);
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
  await store.setRead('7', true);
  assert.equal(store.items[0].viewed, false);
  assert.ok(store.readError);
  assert.equal(store.isMarking('7'), false);
  api.markMatchesViewed = async () => ({ count: '3' });
  await store.setRead('7', true);
  assert.equal(store.readError, '');
  assert.equal(store.unreadCount, '3');
});

test('batches explicit clicks across feed pages in groups of at most 100 IDs', async t => {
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
  const marking = store.setRead(ids[0], true);
  for (const item of store.items) await store.setRead(item.id, true);
  while (store.nextBeforeId) {
    await store.readPage('next');
    for (const item of store.items) await store.setRead(item.id, true);
  }
  firstWrite.resolve({ count: '101' });
  await marking;
  assert.deepEqual(batches, [[ids[0]], ids.slice(1, 101), [ids[101]]]);
  assert.ok(store.items.every(item => item.viewed));
});

test('changing filters keeps explicit clicks and merges their acknowledgements into the new page', async t => {
  const rows = ['1', '2'].map(id => ({ id, viewed: false }));
  const filteredPage = Promise.withResolvers();
  const store = setup(t, ({ kind }) => kind ? filteredPage.promise : { ...page('1'), items: rows });
  const firstWrite = Promise.withResolvers();
  const batches = [];
  window.spektrTelegram.markMatchesViewed = ({ ids }) => {
    batches.push(ids);
    return batches.length === 1 ? firstWrite.promise : Promise.resolve({ count: '0' });
  };
  await store.readPage();
  const marking = store.setRead('1', true);
  await store.setRead('2', true);
  store.setFilters({ kind: 'comment' });
  const reading = store.readPage();
  firstWrite.resolve({ count: '1' });
  await marking;
  filteredPage.resolve({ ...page('1'), items: rows });
  await reading;
  assert.equal(store.unreadCount, '0');
  assert.deepEqual(batches, [['1'], ['2']]);
  assert.deepEqual(store.items.map(item => item.viewed), [true, true]);
});

test('marking one match removes only that ID from unread tabs and updates overlapping tabs', async t => {
  const rows = ['10', '11'].map(id => ({ id, viewed: false }));
  const store = setup(t, async () => ({ ...page('10'), items: rows }));
  const writes = [];
  window.spektrTelegram.markMatchesViewed = async ({ ids }) => { writes.push(ids); return { count: '1' }; };
  const first = store.active;
  await store.readPage();
  store.add();
  store.setFilters({ unreadOnly: true });
  await store.readPage();
  assert.deepEqual(writes, []);
  await store.setRead('10', true);
  assert.deepEqual(writes, [['10']]);
  assert.deepEqual(store.items.map(row => row.id), ['11']);
  assert.deepEqual(first.items.map(row => row.viewed), [true, false]);
});

test('restoring a match reloads unread tabs and wins over an outstanding page read', async t => {
  const stale = { ...page('7'), items: [{ id: '7', viewed: true }] };
  const late = Promise.withResolvers();
  let restored = false;
  const store = setup(t, async ({ unreadOnly }) => unreadOnly
    ? { ...page('7'), items: restored ? [{ id: '7', viewed: false }] : [] }
    : stale);
  const first = store.active;
  await store.readPage();
  store.add();
  const filtered = store.active;
  store.setFilters({ unreadOnly: true });
  await store.readPage();
  assert.deepEqual(filtered.items, []);
  store.select(first.id);
  const api = window.spektrTelegram;
  api.markMatchesUnread = async ({ ids }) => {
    assert.deepEqual(ids, ['7']);
    restored = true;
    return { count: '1' };
  };
  const list = api.listMatches;
  api.listMatches = request => request.unreadOnly ? list(request) : late.promise;
  const poll = store.readPage();
  await store.setRead('7', false);
  late.resolve(stale);
  await poll;
  assert.equal(store.unreadCount, '1');
  assert.equal(first.items[0].viewed, false);
  assert.deepEqual(filtered.items, first.items);
});

test('mixed clicks serialize both states, suppress duplicates and preserve failed marks', async t => {
  const items = [{ id: '1', viewed: false }, { id: '2', viewed: true }, { id: '3', viewed: false }];
  const store = setup(t, async () => ({ ...page('1'), items }));
  const api = window.spektrTelegram;
  const pending = Promise.withResolvers();
  const calls = [];
  api.markMatchesViewed = ({ ids }) => {
    calls.push(['read', ...ids]);
    return ids.includes('1') ? pending.promise : { count: '0' };
  };
  api.markMatchesUnread = async ({ ids }) => {
    calls.push(['unread', ...ids]);
    throw new DesktopError('unknown method', 'UNIMPLEMENTED');
  };
  await store.readPage();
  const write = store.setRead('1', true);
  await store.setRead('2', false);
  await store.setRead('2', false);
  await store.setRead('3', true);
  assert.equal(store.isMarking('2'), true);
  assert.equal(calls.length, 1);
  pending.resolve({ count: '1' });
  await write;
  assert.deepEqual(calls, [['read', '1'], ['unread', '2'], ['read', '3']]);
  assert.match(store.readError, /обновить Spektr Server/);
  assert.ok(store.items.every(item => item.viewed));
  assert.equal(store.readBusy, false);
});

test('bulk read uses the current selection across pages without a cursor and blocks duplicate writes', async t => {
  const store = setup(t, async () => ({ ...page('10', '9'), items: [{ id: '10', viewed: false }] }));
  const api = window.spektrTelegram;
  const writes = [];
  const bulk = Promise.withResolvers();
  api.markFilteredMatchesViewed = query => { writes.push(query); return bulk.promise; };
  api.getMatchUnreadCount = async () => ({ count: '3' });
  const first = store.active;
  store.add();
  const filters = { kind: 'comment', collection: 'News', search: 'abc', minPriority: '7',
    review: { ...defaults, favorites: true, source: 'chat' } };
  store.setFilters(filters);
  await store.readPage();
  await store.readPage('next');
  assert.equal(store.pageNumber, 2);
  const marking = store.markAllViewed();
  assert.ok(store.isMarking('10'));
  await store.markAllViewed();
  await store.setRead('10', true);
  bulk.resolve({});
  await marking;
  assert.deepEqual(writes, [{ ...filters, unreadOnly: true }]);
  assert.equal(first.loaded, true);
  assert.equal(store.unreadCount, '3');
  assert.equal(store.filters.unreadOnly, undefined);
  assert.equal(store.readBusy, false);
});

test('an unsuccessful bulk read can be retried and a server switch invalidates its response', async t => {
  const store = setup(t, async () => page('7'));
  const api = window.spektrTelegram;
  api.markFilteredMatchesViewed = async () => { throw Error('Нет связи'); };
  await assert.rejects(store.markAllViewed(), /Нет связи/);
  assert.equal(store.readBusy, false);
  const old = Promise.withResolvers();
  api.markFilteredMatchesViewed = () => old.promise;
  const marking = store.markAllViewed();
  store.reset();
  old.resolve({});
  await marking;
  assert.equal(store.active.loaded, false);
  assert.equal(store.unreadCount, null);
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

test('tabs isolate filters, sizes and cursors while background reads update only their owner', async t => {
  const pending = Promise.withResolvers();
  const queries = [];
  const store = setup(t, async query => {
    queries.push(query);
    if (query.search === 'second') return pending.promise;
    return query.beforeId ? page('8') : page('10', '9');
  });
  const first = store.active;
  store.setFilters({ search: 'first' });
  await store.readPage();
  await store.readPage('next');
  store.add();
  const second = store.active;
  assert.equal(store.filters.search, 'first');
  assert.equal(store.pageNumber, 1);
  store.setFilters({ search: 'second' });
  second.resize(100);
  const read = store.readPage();
  store.select(first.id);
  pending.resolve(page('20'));
  await read;
  assert.equal(store.pageNumber, 2);
  assert.equal(store.items[0].id, '8');
  assert.equal(second.items[0].id, '20');
  assert.equal(store.filters.search, 'first');
  first.resize(50);
  await store.readPage();
  assert.deepEqual(queries.map(q => [q.limit, q.beforeId]), [[25, ''], [25, '9'], [100, ''], [50, '']]);
  first.resize(101);
  assert.equal(first.pageSize, 50);
  store.close(first.id);
  assert.equal(store.active.id, second.id);
  store.reset();
  assert.equal(store.tabs.length, 1);
  assert.equal(store.active.pageSize, 25);
  assert.deepEqual(store.items, []);
});

test('match tabs restore the active query and cursor per connection without storing results', async t => {
  const requests = [];
  const store = setup(t, async query => {
    requests.push(query);
    return { ...page('1', '41'), items: [{ id: '1', text: 'private body' }] };
  });
  const records = new Map();
  let writes = 0;
  window.localStorage = {
    getItem: key => records.get(key) ?? null,
    setItem(key, value) { records.set(key, value); writes++; },
  };
  const scope = effectScope();
  t.after(() => scope.stop());
  const server = { ip: 'server', port: 111, healthPort: 80, tls: false, configured: true, approvalCode: 'hidden' };
  const access = shallowRef(server);
  scope.run(() => useWorkspaceScope(() => access.value));
  store.setFilters({ review: { ...defaults }, search: 'first' });
  store.add();
  store.active.title = 'Comments';
  store.active.resize(100);
  const filters = { unreadOnly: true, review: { ...defaults, favorites: true, tag: 'news' }, search: 'second',
    sortBy: '', ascending: false, kind: 'comment', collection: 'News', minPriority: '0' };
  store.setFilters(filters);
  await store.readPage();
  await store.readPage('next');
  const before = writes;
  await store.readPage();
  assert.equal(writes, before);
  store.select(store.tabs[0].id);
  store.select(store.tabs[1].id);
  access.value = { ...server, port: 222 };
  assert.equal(store.tabs.length, 1);
  assert.equal(store.filters.search, '');
  store.setFilters({ review: { ...defaults }, search: 'other endpoint' });
  access.value = { ...server, configured: false };
  access.value = server;
  assert.equal(records.size, 2);
  assert.doesNotMatch(JSON.stringify([...records]), /private body|hidden/);
  assert.equal(store.tabs.length, 2);
  assert.equal(store.active.title, 'Comments');
  assert.equal(store.active.pageSize, 100);
  assert.equal(store.pageNumber, 2);
  assert.deepEqual(store.filters, filters);
  assert.deepEqual(store.items, []);
  await store.readPage();
  assert.equal(requests.at(-1).beforeId, '41');
  store.close(store.active.id);
  access.value = { ...server, port: 222 };
  assert.equal(store.filters.search, 'other endpoint');
  access.value = server;
  assert.equal(store.tabs.length, 1);
  assert.equal(store.filters.search, 'first');
});

test('inactive tabs count distinct filter sets across all pages and discard stale results', async t => {
  const store = setup(t, async () => page('1', '2'));
  const api = window.spektrTelegram;
  api.getMatchUnreadCount = async () => ({ count: '9007199254740993' });
  const calls = [];
  api.getFilteredMatchUnreadCount = async query => {
    calls.push(query);
    return { count: query.kind ? '130' : '0' };
  };
  const stop = store.startTabCounts();
  t.after(stop);
  const first = store.active;
  store.add();
  store.setFilters({ kind: 'comment', review: { ...defaults, favorites: true } });
  const second = store.active;
  store.add();
  store.setFilters({ sortBy: 'sentAt', ascending: true });
  store.active.resize(100);
  await store.refreshCounts();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].review.favorites, true);
  assert.equal(calls[0].limit, undefined);
  assert.equal(store.tabCount(first.filters), '9007199254740993');
  assert.equal(store.tabCount(second.filters), '130');
  assert.equal(store.tabCount(store.filters), '130');
  const stale = Promise.withResolvers();
  api.getFilteredMatchUnreadCount = () => stale.promise;
  const pending = store.refreshCounts();
  store.invalidateTabCounts();
  stale.resolve({ count: '99' });
  await pending;
  assert.equal(store.tabCount(second.filters), '130');
  api.getFilteredMatchUnreadCount = async () => ({ count: '129' });
  store.select(first.id);
  await store.refreshCounts();
  assert.equal(store.tabCount(second.filters), '129');
  stop();
  assert.equal(store.tabCount(second.filters), null);
});

test('unchanged nested metadata reuses rows and updates to author or notes refresh them', async t => {
  const row = { id: '10', reasons: [], author: { username: 'name' },
    review: { entry: { note: '' }, previousMatch: false } };
  const store = setup(t, async () => ({ ...page('10'), items: [structuredClone(row)] }));
  await store.readPage();
  const original = store.items[0];
  await store.readPage();
  assert.equal(store.items[0], original);
  row.review.entry.note = 'новое';
  await store.readPage();
  assert.equal(store.items[0].review.entry.note, 'новое');
  row.author.username = 'edited';
  await store.readPage();
  assert.equal(store.items[0].author.username, 'edited');
  row.review.previousMatch = true;
  await store.readPage();
  assert.equal(store.items[0].review.previousMatch, true);
});
