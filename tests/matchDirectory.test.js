import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createMatchReader, matchViewRequest, openTelegramLink } from '../src/main/grpc/matches.js';
import { encodeRequest } from '../src/main/grpc/protocol.js';
import { createCatalogActions } from '../src/main/grpc/rule-catalog.js';
import { MAX_GRPC_REQUEST_BYTES } from '../src/main/config/transport.js';
import { MAX_TARGET_ID } from '../src/shared/config/telegram.js';
import { desktopKey } from '../src/renderer/api/desktop.ts';
import { useMatchesStore } from '../src/renderer/features/matches/stores/matches.ts';

function feed(transport) {
  const pinia = createPinia();
  const read = createMatchReader(transport);
  const replies = [];
  const matches = {
    async listMatches(query) {
      const page = await read(query);
      replies.push(page);
      return structuredClone(page);
    },
  };
  createApp({}).provide(desktopKey, { matches }).use(pinia);
  return { store: useMatchesStore(pinia), replies };
}

test('only a confirmed directory version can omit the IPC payload, including after a reset or a new channel', async () => {
  let channel = {};
  let version = 'first';
  let names = Array.from({ length: 10_000 }, (_, i) => 'Группа ' + i);
  const requests = [];
  const { store, replies } = feed({
    activeChannel: () => channel,
    async unary(_, request) {
      const known = request.knownCollectionsVersion;
      requests.push(known);
      return { items: [], nextBeforeId: '', collectionsVersion: version,
        collections: version && version === known ? [] : names };
    },
  });
  await store.readPage();
  const original = store.collections;
  assert.deepEqual(original, names);
  store.setFilters({ search: 'abc' });
  await store.readPage();
  assert.ok(replies.at(-1).collections === null);
  assert.equal(store.collections, original);
  store.reset();
  await store.readPage();
  assert.deepEqual(store.collections, names);
  channel = {};
  names = ['Другой канал'];
  await store.readPage();
  assert.deepEqual(store.collections, names);
  version = 'empty';
  names = [];
  await store.readPage();
  assert.deepEqual(replies.at(-1).collections, []);
  assert.deepEqual(store.collections, []);
  version = '';
  names = ['Старый сервер'];
  await store.readPage();
  await store.readPage();
  assert.deepEqual(replies.at(-1).collections, names);
  assert.deepEqual(requests, ['', 'first', 'first', '', 'first', 'empty', '']);
});

test('a filtered-out reply cannot make the next page omit a directory that Pinia never received', async () => {
  const late = Promise.withResolvers();
  const channel = {};
  const { store, replies } = feed({
    activeChannel: () => channel,
    unary: (_, { knownCollectionsVersion }) => knownCollectionsVersion
      ? { collectionsVersion: 'new', collections: [], items: [], nextBeforeId: '' } : late.promise,
  });
  const old = store.readPage();
  store.setFilters({ search: 'update' });
  const fresh = store.readPage();
  late.resolve({ collectionsVersion: 'new', collections: ['Новая'], items: [], nextBeforeId: '' });
  await Promise.all([old, fresh]);
  assert.deepEqual(replies.at(-1).collections, ['Новая']);
  assert.deepEqual(store.collections, ['Новая']);
});

test('a paged match search budgets the longest cursor before dispatch, preserving the exact byte boundary', async () => {
  const channel = {};
  const cursor = String(MAX_TARGET_ID);
  const sent = [];
  const { store } = feed({
    activeChannel: () => channel,
    async unary(name, request) {
      sent.push(encodeRequest(name, request).bytes.length);
      return { items: [], collections: [], collectionsVersion: 'v1', nextBeforeId: request.beforeId ? '' : cursor };
    },
  });
  const search = 'ю'.repeat(4080);
  store.setFilters({ search: search + 'x' });
  await assert.rejects(store.readPage(), { publicCode: 'INVALID_ARGUMENT', message: /8 КиБ/ });
  assert.deepEqual(sent, []);
  store.setFilters({ search });
  await store.readPage();
  await store.readPage('next');
  assert.equal(sent.length, 2);
  assert.equal(sent[1], MAX_GRPC_REQUEST_BYTES);
  assert.equal(store.pageNumber, 2);
});

test('invalid local match inputs use the same public error code', async () => {
  const invalid = { publicCode: 'INVALID_ARGUMENT' };
  assert.throws(() => matchViewRequest({ ids: 'bad' }), invalid);
  assert.throws(() => matchViewRequest({ ids: ['bad'] }), invalid);
  await assert.rejects(openTelegramLink('file://invalid', assert.fail), invalid);
  const read = createMatchReader({ activeChannel: assert.fail, unary: assert.fail });
  await assert.rejects(read({ knownCollectionsVersion: 42 }), invalid);
});

test('unknown kinds cannot replace a cached directory or become editable rule keys', async () => {
  const channel = {};
  const invalid = { publicCode: 'DATA_LOSS', message: /Обновите ленту/ };
  const legacy = { kind: '', commentUrl: '', reasons: [{ kind: '' }] };
  let page = { collectionsVersion: 'v1', collections: ['Первая'], items: [legacy], nextBeforeId: '' };
  const requests = [];
  const transport = {
    activeChannel: () => channel,
    async unary(_, request) {
      requests.push(request.knownCollectionsVersion);
      return structuredClone(page);
    },
  };
  const read = createMatchReader(transport);
  const { items: [item] } = await read();
  assert.equal(item.kind, 'message');
  assert.equal(item.reasons[0].kind, 'phrase');
  page = { ...page, collectionsVersion: 'v2', items: [{ ...legacy, kind: 'unsupported' }] };
  await assert.rejects(read(), invalid);
  page.items = [{ ...legacy, reasons: [{ kind: 'unsupported' }] }];
  await assert.rejects(read(), invalid);
  assert.deepEqual(requests, ['', 'v1', 'v1']);

  const catalog = createCatalogActions(transport);
  page = { rules: [{ kind: '', version: '2' }], collections: [], total: 1 };
  await assert.rejects(catalog.listRules(), { publicCode: 'DATA_LOSS', message: /Обновите список/ });
});
