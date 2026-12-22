import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { createTelegramClient } from '../src/main/grpc/client.js';
import { rpcMetadata } from '../src/shared/contracts/transport.js';
import { TelegramSessions as ClientSessions } from '../src/main/grpc/protocol.js';
import { registerTelegramIpc } from '../src/main/grpc/ipc.js';
import { rpcError } from '../src/main/grpc/errors.js';
import { createDesktopApi, DesktopError } from '../src/renderer/api/desktop.ts';
import { openTelegramLink } from '../src/main/grpc/matches.js';
import { createServerConnection } from '../src/main/connection/connection.js';

const proto = fileURLToPath(new URL('../proto/spektr/v1/telegram_sessions.proto', import.meta.url));
const { TelegramSessions } = grpc.loadPackageDefinition(loader.loadSync(proto, { oneofs: true })).spektr.v1;
const connected = { accountName: 'reader', userId: '9223372036854775807' };
const participating = { ...connected, connected: true, acceptsJoins: true };
const target = { id: '100', reference: '@example', accountName: '', status: 'pending', chatId: '' };
const token = 'testing-local-transport';

async function fixture(t, handlers = {}, options) {
  const server = new grpc.Server();
  const received = [];
  function unary(method, answer) {
    return (call, reply) => {
      if (call.metadata.get('authorization')[0] !== 'Bearer ' + token) {
        return reply({ code: grpc.status.UNAUTHENTICATED, details: 'private rejection details' });
      }
      received.push([method, call.request]);
      reply(null, answer);
    };
  }
  server.addService(TelegramSessions.service, {
    listSessions: unary('listSessions', { sessions: [participating] }),
    connectSession: unary('connectSession', connected),
    setParticipationChecked: unary('setParticipationChecked', { ...participating, acceptsJoins: false }),
    addTarget: unary('addTarget', target),
    listTargets: unary('listTargets', { targets: [target], nextBeforeId: target.id }),
    ...handlers,
  });
  const port = await new Promise((resolve, reject) =>
    server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(),
      (error, value) => error ? reject(error) : resolve(value)));
  let endpoint = { ip: '127.0.0.1', port: 8080 };
  let saved = null;
  const store = {
    readServerEndpoint: () => endpoint,
    saveServerEndpoint(value) {
      if (value?.ip !== endpoint?.ip || value?.port !== endpoint?.port) saved = null;
      endpoint = value;
    },
    readServerCredentials: () => saved,
    saveServerCredentials: value => { saved = value; },
    clearServerCredentials: () => { saved = null; },
  };
  const telegram = createTelegramClient(store, options);
  t.after(() => { telegram.reset(); server.forceShutdown(); });
  return { telegram, port, store, received };
}

test('authenticates to the selected endpoint and passes sessions and target pagination over gRPC', async t => {
  const { telegram, port, received } = await fixture(t);
  const options = { port, tls: false, token };
  await assert.rejects(telegram.configure({ ...options, token: 'invalid' }), error =>
    /токен/i.test(error.message) && !error.message.includes('private'));
  assert.equal(telegram.state().configured, false);
  assert.deepEqual(await telegram.configure(options), {
    configured: true, ip: '127.0.0.1', port, tls: false, remembered: true, restoreError: '',
  });
  assert.deepEqual(await telegram.listSessions(), { sessions: [participating] });
  assert.deepEqual(await telegram.connectSession({ accountName: 'reader' }), connected);
  assert.throws(() => telegram.setParticipation({ accountName: 'reader', enabled: 'false' }), /принимает/);
  assert.throws(() => telegram.setParticipation({ accountName: 'reader', enabled: false }), /данные/);
  assert.deepEqual(await telegram.setParticipation({ accountName: 'reader', expectedUserId: connected.userId, enabled: false }),
    { ...participating, acceptsJoins: false });
  assert.deepEqual(await telegram.addTarget({ reference: '@example' }), target);
  assert.deepEqual(await telegram.listTargets({ beforeId: '200', limit: 20 }), { targets: [target], nextBeforeId: '100' });
  assert.deepEqual(received.slice(2), [
    ['connectSession', { accountName: 'reader' }],
    ['setParticipationChecked', { accountName: 'reader', expectedUserId: connected.userId, enabled: false, _enabled: 'enabled' }],
    ['addTarget', { reference: '@example', refreshMemberships: true }], ['listTargets', { beforeId: '200', limit: 20 }],
  ]);
});

test('target lists accept 100 rows and reject 101 before sending an RPC', async t => {
  const { telegram, port, received } = await fixture(t);
  await telegram.configure({ port, token, tls: false });
  await telegram.listTargets({ limit: 100 });
  assert.throws(() => telegram.listTargets({ limit: 101 }));
  assert.deepEqual(received.filter(([method]) => method === 'listTargets'),
    [['listTargets', { beforeId: '', limit: 100 }]]);
});

function preloadTelegram(telegram, handlers = new Map()) {
  const frame = { url: 'file:///spektr/index.html' };
  const contents = { isDestroyed: () => false, mainFrame: frame };
  const event = { sender: contents, senderFrame: frame };
  registerTelegramIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, rendererUrl: frame.url,
    getContents: () => contents, telegram });
  const exposed = {};
  runInNewContext(readFileSync(new URL('../src/main/preload.cjs', import.meta.url), 'utf8'), {
    process: { isMainFrame: true },
    require: () => ({
      contextBridge: { exposeInMainWorld: (name, api) => { exposed[name] = api; } },
      ipcRenderer: { invoke: (name, ...args) => handlers.get(name)(event, ...args) },
    }),
  });
  return exposed.spektrTelegram;
}

test('login diagnostics distinguish invalid Telegram answers from device credentials', () => {
  const meta = new grpc.Metadata();
  meta.set('spektr-login-reason', 'invalid_answer');
  assert.match(rpcError(grpc.status.UNAUTHENTICATED, 'createSession', meta).message, /код или пароль/);
  meta.set('spektr-login-reason', 'private');
  assert.equal(rpcError(grpc.status.UNAUTHENTICATED, 'createSession', meta).message,
    rpcError(grpc.status.UNAUTHENTICATED, 'createSession').message);
});

test('every Telegram preload method reaches exactly its matching main handler', async () => {
  const handlers = new Map();
  const actions = new Proxy({}, { get: (_, action) => () => action });
  const bridge = preloadTelegram(actions, handlers);
  const methods = Object.keys(bridge).filter(name => name !== 'onAccessChanged' && name !== 'results');
  assert.deepEqual(methods.map(name => 'spektr:telegram:' + name).sort(), [...handlers.keys()].sort());
  assert.deepEqual(Object.keys(bridge.results).sort(), [...methods].sort());
  const adapter = createDesktopApi({ spektrTelegram: bridge }).connection;
  assert.deepEqual(Object.keys(adapter).sort(), [...methods, 'onAccessChanged'].sort());
  for (const name of methods) {
    assert.equal(await bridge[name](), name);
    assert.equal(await adapter[name](), name);
    assert.deepEqual(await bridge.results[name](), { state: name });
  }
});

test('structured IPC carries a safe status across contexts while legacy requests still reject with a message', async () => {
  const conflict = rpcError(grpc.status.ABORTED, 'setChatCapture');
  conflict.metadata = { secret: 'private' };
  const bridge = preloadTelegram({
    setChatCapture: () => { throw conflict; },
    listSessions: () => { throw Object.assign(new Error('private'), { code: grpc.status.PERMISSION_DENIED }); },
  });
  const api = createDesktopApi({ spektrTelegram: bridge });
  assert.deepEqual(await bridge.results.setChatCapture({}), { error: conflict.message, code: 'ABORTED' });
  await assert.rejects(bridge.setChatCapture({}), { message: conflict.message });
  await assert.rejects(api.capture.setChatCapture({}), error =>
    error instanceof DesktopError && error.code === 'ABORTED' && error.message === conflict.message);
  await assert.rejects(api.sessions.listSessions(), error =>
    error instanceof DesktopError && error.code === 'UNKNOWN' && !error.message.includes('private'));
  const offline = createDesktopApi({ spektrTelegram: preloadTelegram(createTelegramClient({})) });
  await assert.rejects(offline.capture.setChatCapture({ accountName: 'reader', userId: '42', chatIds: [] }),
    error => error instanceof DesktopError && error.code === 'INVALID_ARGUMENT' && !error.needsWriteCheck);
});

test('local validation consistently reports invalid arguments across the IPC boundary', async () => {
  const bridge = preloadTelegram(createTelegramClient({}));
  const requests = [
    ['listTargets', { limit: 101 }],
    ['listSessionErrors', { accountName: 'reader', limit: 101 }],
    ['listSessionErrors', { accountName: 'reader', beforeId: 'bad' }],
    ['listSessionMemberships', { accountName: 'reader', refresh: 'false' }],
    ['listSessionTargets', { accountName: 'reader', category: 'invalid' }],
    ['markMatchesViewed', { ids: 'bad' }],
    ['markMatchesViewed', { ids: ['bad'] }],
    ['markMatchesUnread', { ids: ['bad'] }],
    ['saveRule', { kind: 'phrase', value: '', priority: 1 }],
  ];
  for (const [name, input] of requests) {
    assert.equal((await bridge.results[name](input)).code, 'INVALID_ARGUMENT', name);
  }
});

test('the sandboxed bridge exposes only public operations and drops extra arguments', async () => {
  const handlers = new Map();
  const bridge = preloadTelegram({
    configure() {}, reset() {}, probe() {}, refreshEndpoint() {},
    listSessions: input => input,
    listRules: input => input,
  }, handlers);
  for (const internal of ['configure', 'reset', 'probe', 'refreshEndpoint', 'invoke']) {
    assert.equal(Object.hasOwn(bridge, internal), false);
    assert.equal(Object.hasOwn(bridge.results, internal), false);
    assert.equal(handlers.has('spektr:telegram:' + internal), false);
  }
  assert.equal(await bridge.listSessions('ignored'), undefined);
  assert.deepEqual(await bridge.results.listSessions('ignored'), { state: undefined });
  assert.deepEqual(await bridge.listRules({ limit: 6 }, 'ignored'), { limit: 6 });
  runInNewContext(readFileSync(new URL('../src/main/preload.cjs', import.meta.url), 'utf8'), {
    process: { isMainFrame: false }, require: () => assert.fail('A subframe cannot install the bridge'),
  });
});

test('catalog edits carry the original version and block missing versions before the RPC', async t => {
  const rule = { id: '2', version: '9007199254740993', kind: 'phrase', value: 'новости', priority: 1 };
  const group = { id: '3', name: 'Утро', version: '9' };
  const received = [];
  const handlers = { listRules(_call, done) { done(null, { rules: [rule], collections: [group], total: 1 }); } };
  for (const name of ['saveRule', 'deleteRule', 'saveCollection', 'deleteCollection']) {
    handlers[name] = (call, done) => {
      received.push([name, call.request.id, call.request.version]);
      done({ code: grpc.status.ABORTED });
    };
  }
  const { telegram, port } = await fixture(t, handlers);
  await telegram.configure({ port, token });
  const api = preloadTelegram(telegram);
  const { rules: [entry], collections: [collection] } = await api.listRules({});
  for (const name of Object.keys(handlers).slice(1)) {
    const item = name.endsWith('Rule') ? entry : collection;
    await assert.rejects(api[name]({ ...item, version: '' }), /Обновите Spektr Server/);
    await assert.rejects(api[name](item), /Обновите список/);
  }
  assert.deepEqual(received, [
    ['saveRule', rule.id, rule.version], ['deleteRule', rule.id, rule.version],
    ['saveCollection', group.id, group.version], ['deleteCollection', group.id, group.version],
  ]);
});

test('rule pagination reuses collections only on the same channel with a matching version', async t => {
  const requests = [];
  let collections = [{ id: '1', name: 'Before', version: '2' }];
  let collectionsVersion = '2';
  const { telegram, port } = await fixture(t, {
    listRules({ request }, done) {
      requests.push(request.knownCollectionsVersion);
      done(null, { collectionsVersion, collections: request.knownCollectionsVersion === collectionsVersion ? [] : collections });
    },
  });
  await telegram.configure({ port, token });
  assert.deepEqual((await telegram.listRules()).collections, collections);
  assert.deepEqual((await telegram.listRules({ offset: 1 })).collections, collections);
  collections = [{ id: '1', name: 'After', version: '3' }];
  collectionsVersion = '3';
  assert.deepEqual((await telegram.listRules()).collections, collections);
  await telegram.configure({ port, token });
  assert.deepEqual((await telegram.listRules()).collections, collections);
  assert.deepEqual(requests, ['', '2', '2', '']);
});

test('manual and fallback saves encode each SaveRule only once before sending', async t => {
  const delivered = [];
  const { telegram, port } = await fixture(t, {
    saveRule(call, reply) {
      delivered.push(call.request.value);
      reply(null, {});
    },
  });
  await telegram.configure({ port, token });
  const serialize = t.mock.method(ClientSessions.service.SaveRule, 'requestSerialize');
  const rule = { kind: 'phrase', value: 'manual', priority: 0 };
  await telegram.saveRule(rule);
  // The test server has no ImportRules handler, like a pre-batch server.
  const result = await telegram.importRules({ rules: [{ ...rule, value: 'fallback' }] });
  assert.equal(result.added, 1);
  assert.deepEqual(delivered, ['manual', 'fallback']);
  assert.equal(serialize.mock.callCount(), 2);
});

test('import preserves a row that just fits SaveRule, then stops before an oversized row', async t => {
  const sent = [];
  const { telegram, port } = await fixture(t, {
    importRules(call, reply) {
      sent.push('importRules');
      reply(null, { added: call.request.rules.length });
    },
    saveRule(call, reply) {
      sent.push('saveRule');
      reply(null, {});
    },
  });
  await telegram.configure({ port, token });
  const phrase = (value, comment = '') => ({ kind: 'phrase', value, priority: 0, comment });
  const result = await telegram.importRules({ rules: [
    phrase('x'), phrase('y', 'a'.repeat(8172)), phrase('z', 'ю'.repeat(4096)), phrase('w'),
  ] });
  assert.deepEqual(sent, ['importRules', 'saveRule']);
  assert.deepEqual([result.added, result.duplicates, result.failedRule], [2, 0, 3]);
  assert.match(result.error, /8 КиБ/);
});

test('manual and imported SaveRule match the server boundary of 8192 bytes and reject byte 8193 locally', async t => {
  const delivered = [];
  const { telegram, port } = await fixture(t, {
    saveRule(call, reply) {
      delivered.push(TelegramSessions.service.SaveRule.requestSerialize(call.request).length);
      reply(null, {});
    },
  });
  await telegram.configure({ port, token });
  const fits = { kind: 'phrase', value: 'x', priority: 0, comment: 'ю'.repeat(4086) };
  const oversized = { ...fits, comment: fits.comment + 'x' };
  await telegram.saveRule(fits);
  const result = await telegram.importRules({ rules: [fits, oversized] });
  assert.equal(result.failedRule, 2);
  assert.match(result.error, /8 КиБ/);
  await assert.rejects(telegram.saveRule(oversized), { message: result.error });
  // No ReplaceRule on this old server. Never retry the edit as a create.
  await assert.rejects(telegram.saveRule({ ...fits, id: '7', version: '1' }), /Обновите Spektr Server/);
  assert.deepEqual(delivered, [8192, 8192]);
});

test('editing a full 8192-byte record preserves exact IDs without leaking metadata to later creates', async t => {
  const calls = [];
  const { telegram, port } = await fixture(t, {
    replaceRule(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      assert.deepEqual(call.metadata.get(rpcMetadata.ruleId), ['9007199254740993']);
      assert.deepEqual(call.metadata.get(rpcMetadata.ruleVersion), ['9223372036854775807']);
      assert.equal(call.request.id, '');
      assert.equal(call.request.version, undefined);
      assert.equal(TelegramSessions.service.ReplaceRule.requestSerialize(call.request).length, 8192);
      calls.push('replace');
      reply(null, {});
    },
    saveRule(call, reply) {
      assert.deepEqual(call.metadata.get(rpcMetadata.ruleId), []);
      assert.deepEqual(call.metadata.get(rpcMetadata.ruleVersion), []);
      calls.push('create');
      reply(null, {});
    },
  });
  await telegram.configure({ port, token });
  const rule = { kind: 'phrase', value: 'x', priority: 0, comment: 'ю'.repeat(4086) };
  const edit = { ...rule, id: '9007199254740993', version: '9223372036854775807' };
  await telegram.saveRule(edit);
  await assert.rejects(telegram.saveRule({ ...edit, comment: rule.comment + 'x' }), /8 КиБ/);
  await telegram.saveRule(rule);
  assert.deepEqual(calls, ['replace', 'create']);
});

test('bulk rule creation sends authenticated chunks and preserves exact sender IDs across IPC and gRPC', async t => {
  const batches = [];
  const { telegram, port } = await fixture(t, {
    importRules(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      batches.push(call.request.rules);
      reply(null, { added: call.request.rules.length });
    },
  });
  await telegram.configure({ port, token });
  const rule = { kind: 'sender', value: '9007199254740993', priority: 4, comment: 'метка' };
  const result = await preloadTelegram(telegram).importRules({ rules: Array(101).fill(rule), collectionId: '5' });
  assert.deepEqual(batches.map(rows => rows.length), [100, 1]);
  assert.deepEqual(batches[1][0], { ...rule, collectionId: '5', id: '' });
  assert.deepEqual(result, { added: 101, duplicates: 0, failedRule: 0, error: '' });
});

test('large matches retain the cursor, collections and every reason on a single authenticated channel', async t => {
  const { telegram, port } = await fixture(t, {
    listMatches(_call, reply) { reply({ code: grpc.status.OUT_OF_RANGE }); },
    streamMatch(call) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      assert.equal(call.request.search, 'пример');
      call.write({ collections: ['Метки'] });
      for (const value of ['a', 'b']) call.write({ items: [{ id: '7', reasons: [{ value }] }] });
      call.write({ nextBeforeId: '7' });
      call.end();
    },
  });
  await telegram.configure({ port, token });
  const page = await telegram.listMatches({ search: 'пример', limit: 25 });
  assert.deepEqual(page.collections, ['Метки']);
  assert.equal(page.nextBeforeId, '7');
  assert.equal(page.items.length, 1);
  assert.deepEqual(page.items[0].reasons.map(reason => reason.value), ['a', 'b']);
});

test('partial streams and mismatched records never replace the current feed', async t => {
  const { telegram, port } = await fixture(t, {
    listMatches(_call, reply) { reply({ code: grpc.status.OUT_OF_RANGE }); },
    streamMatch(call) {
      call.write({ items: [{ id: '3' }] });
      if (call.request.search === 'mixed') {
        call.write({ items: [{ id: '2' }] });
        call.write({ nextBeforeId: '2' });
      }
      call.end();
    },
  });
  await telegram.configure({ port, token });
  for (const search of ['mixed', 'truncated']) {
    await assert.rejects(telegram.listMatches({ search }), /неполная запись/);
  }
});

test('old servers can return a smaller page when a full page exceeds the decoder limit', async t => {
  const sizes = [];
  const { telegram, port } = await fixture(t, {
    listMatches(call, reply) {
      sizes.push(call.request.limit);
      const items = Array.from({ length: call.request.limit }, (_, i) => ({ id: String(3 - i), text: 'x'.repeat(2200000) }));
      reply(null, { items, nextBeforeId: items.at(-1).id });
    },
  });
  await telegram.configure({ port, token });
  const page = await telegram.listMatches({ limit: 2 });
  assert.deepEqual(sizes, [2, 1]);
  assert.equal(page.nextBeforeId, '3');
});

test('match history crosses the preload bridge with exact IDs, filters, reasons and cursor', async t => {
  const id = '9007199254740993';
  const url = 'https://t.me/c/123456/45';
  const item = {
    avatarSender: id, avatarSession: '123',
    author: { senderId: id, username: 'speaker', senderKind: 'user', signature: '', verified: false, messageId: '91' },
    id, senderId: id, detectedAt: '2026-12-08T15:00:00Z', account: 'reader', chatTitle: 'Группа', sender: '@speaker', text: 'Куплю дом',
    sentAt: '2026-12-08T14:00:00Z', kind: 'comment', postUrl: url, commentUrl: url + '?comment=91', priority: 0,
    viewed: true, reasons: [{ kind: 'phrase', value: 'дом', matchedText: 'дом', priority: 0, collection: 'Жильё', comment: 'Продажа' }],
  };
  const page = { items: [item], nextBeforeId: id, collections: ['Жильё'] };
  const requests = [];
  const { telegram, port } = await fixture(t, {
    listMatches(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      requests.push(call.request);
      reply(null, page);
    },
    getMatchUnreadCount(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      reply(null, { count: '2' });
    },
    markMatchesViewed(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      assert.deepEqual(call.request.ids, [id]);
      reply(null, { count: '1' });
    },
    markMatchesUnread(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      assert.deepEqual(call.request.ids, [id]);
      reply(null, { count: '2' });
    },
    resolveMatchLink(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      assert.deepEqual(call.request, { id, kind: 'comment' });
      reply(null, { url: item.commentUrl });
    },
  });
  await telegram.configure({ port, token });
  const opened = [];
  const bridge = preloadTelegram({ ...telegram, openTelegramLink: link => openTelegramLink(link, async value => {
    opened.push(value);
    if (opened.length > 2) throw Error('private operating system details');
  }) });
  assert.deepEqual(await bridge.getMatchUnreadCount(), { count: '2' });
  assert.deepEqual(await bridge.markMatchesViewed({ ids: [id, id] }), { count: '1' });
  await assert.rejects(bridge.markMatchesViewed({ ids: [Number(id)] }));
  assert.deepEqual(await bridge.markMatchesUnread({ ids: [id, id] }), { count: '2' });
  await assert.rejects(bridge.markMatchesUnread({ ids: [Number(id)] }));
  await assert.rejects(bridge.resolveMatchLink({ id: Number(id), kind: 'comment' }));
  await assert.rejects(bridge.resolveMatchLink({ id, kind: 'other' }));
  assert.deepEqual(await bridge.resolveMatchLink({ id, kind: 'comment' }), { url: item.commentUrl });
  const query = { search: 'Куплю', kind: 'comment', collection: 'Жильё', minPriority: '0', beforeId: '9223372036854775807', limit: 25 };
  assert.deepEqual(await bridge.listMatches(query), page);
  await bridge.listMatches();
  const sorted = { ...query, sortBy: 'senderId', ascending: true, beforeId: JSON.stringify([id, id]) };
  await bridge.listMatches(sorted);
  const collections = ['Жильё', 'Новости'];
  await bridge.listMatches({ ...query, collection: '', collections });
  assert.deepEqual(requests, [{ ...query, knownCollectionsVersion: '' },
    { search: '', kind: '', collection: '', minPriority: '', beforeId: '', limit: 0, knownCollectionsVersion: '' },
    { ...sorted, knownCollectionsVersion: '' }, { ...query, collections, knownCollectionsVersion: '' }]);
  for (const invalid of [null, { sortBy: 'bad' }, { ascending: 1 }, { beforeId: 5 }, { beforeId: '9223372036854775808' }, { kind: 'all' },
    { collection: [] }, { collections: [''] }, { collections: [1] }, { search: 'bad\0text' }, { search: '\ud800' }, { minPriority: 0 },
    { minPriority: '00' }, { minPriority: '2147483648' }, { limit: 101 }]) {
    await assert.rejects(bridge.listMatches(invalid), /данные|страницы/);
  }
  assert.equal(requests.length, 4);
  for (const invalid of [
    null, 'file:///message', 'tg://resolve?domain=group&post=1', 'http://t.me/news/9',
    'https://t.me.evil.test/news/9', 'https://t.me@evil.test/news/9', 'https://evil.test@t.me/news/9',
    'https://t.me:443/news/9', 'https://t.me/c/12', 'https://t.me/c/12/0', 'https://t.me/login/123',
    'https://t.me/JoinChat/91', 'https://t.me/%6eews/9', 'https://t.me/news/../other/9',
    'https://t.me/news/9#section', 'https://t.me/news/9\n', 'https://t.me/news\\9',
    'https://t.me/news/9?comment=1&url=other', 'https://t.me/news/9?start=1',
  ]) await assert.rejects(bridge.openTelegramLink(invalid), /Ссылка/);
  assert.deepEqual(opened, []);
  assert.equal(await bridge.openTelegramLink(item.commentUrl), undefined);
  await bridge.openTelegramLink('https://t.me/Public_News/42');
  assert.deepEqual(opened, [item.commentUrl, 'https://t.me/Public_News/42']);
  await assert.rejects(bridge.openTelegramLink(url), /Не удалось открыть ссылку Telegram в системе\./);
});

test('match view requests accept 100 IDs and reject 101 before sending an RPC', async t => {
  const batches = [];
  const { telegram, port } = await fixture(t, {
    markMatchesViewed(call, reply) {
      batches.push(call.request.ids);
      reply(null, { count: '0' });
    },
  });
  await telegram.configure({ port, token });
  const bridge = preloadTelegram(telegram);
  const ids = Array.from({ length: 100 }, (_, i) => String(i + 1));
  assert.deepEqual(await bridge.markMatchesViewed({ ids }), { count: '0' });
  await assert.rejects(bridge.markMatchesViewed({ ids: [...ids, '101'] }), /данные/);
  assert.deepEqual(batches, [ids]);
});

test('session error pages cross authenticated IPC with precise IDs, dates and optional RPC codes', async t => {
  const entry = { id: '9007199254740995', occurredAt: '2026-12-10T12:00:00.000Z', operation: 'rpc',
    method: 'channels.JoinChannel', reason: 'FLOOD_WAIT', rpcCode: 420, retryAt: '2026-12-10T12:02:00.000Z' };
  const unknown = { id: '9007199254740994', occurredAt: entry.occurredAt, operation: 'connect',
    method: '', reason: 'UNAVAILABLE', retryAt: '' };
  const page = { entries: [entry, unknown], nextBeforeId: unknown.id };
  const requests = [];
  const { telegram, port } = await fixture(t, {
    listSessionErrors(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      requests.push(call.request);
      reply(null, page);
    },
  });
  await telegram.configure({ port, token });
  const bridge = preloadTelegram(telegram);
  const query = { accountName: 'reader', beforeId: '9223372036854775807', limit: 2 };
  assert.deepEqual(await bridge.listSessionErrors(query), page);
  for (const invalid of [{ accountName: '' }, { accountName: '../reader' },
    { ...query, beforeId: '9223372036854775808' }, { ...query, beforeId: 0 }, { ...query, limit: 101 }]) {
    await assert.rejects(bridge.listSessionErrors(invalid), /данные|страницы/);
  }
  assert.deepEqual(requests, [query]);
  entry.retryAt = 'invalid timestamp';
  await assert.rejects(bridge.listSessionErrors(query), /журнал/i);
});

test('shows a specific participation reason when available and hides unknown server details', async t => {
  let reason;
  function deny(_call, reply) {
    const metadata = new grpc.Metadata();
    if (reason) metadata.set('spektr-participation-reason', reason);
    reply({ code: grpc.status.FAILED_PRECONDITION, details: 'private detail', metadata });
  }
  const { telegram, port } = await fixture(t, { setParticipationChecked: deny, connectSession: deny });
  await telegram.configure({ port, token });
  const enable = () => telegram.setParticipation({ accountName: 'reader', expectedUserId: connected.userId, enabled: true });
  for (const [value, expected] of [
    ['cleanup_running', /очистка диалогов/], ['session_offline', /Сессия отключена/],
    ['identity_conflict', /аккаунт Telegram уже заняты/], ['session_busy', /другую операцию/],
    ['telegram_wait', /Telegram временно ограничил/], ['private detail', /изменить настройку автовступления/],
    ['constructor', /изменить настройку автовступления/], [undefined, /изменить настройку автовступления/],
  ]) {
    reason = value;
    await assert.rejects(enable(), error => {
      assert.match(error.message, expected);
      assert.doesNotMatch(error.message, /private/);
      return true;
    });
  }
  reason = 'cleanup_running';
  await assert.rejects(telegram.connectSession({ accountName: 'reader' }), /Операция недоступна/);
});

test('deletes the requested offline session and reports when it became active', async t => {
  const counts = { accountName: 'retired', queuedCount: 3, coveredCount: 2, needsInviteCount: 1 };
  const calls = [];
  const { telegram, port } = await fixture(t, {
    deleteSessionChecked(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      calls.push(call.request);
      if (call.request.accountName === 'reader') return reply({ code: grpc.status.FAILED_PRECONDITION });
      if (call.request.expectedRevision === 'old') return reply({ code: grpc.status.ABORTED });
      reply(null, counts);
    },
  });
  await telegram.configure({ port, token });
  await assert.rejects(telegram.deleteSession({ accountName: '' }), /данные/);
  const retired = { accountName: 'retired', expectedRevision: 'current' };
  const reader = { accountName: 'reader', expectedRevision: 'second' };
  const stale = { ...retired, expectedRevision: 'old' };
  await assert.rejects(telegram.deleteSession({ accountName: 'retired' }), /Обновите Spektr Server/);
  await assert.rejects(telegram.deleteSession(stale), /изменилась/);
  assert.deepEqual(await telegram.deleteSession({ ...retired, force: true }), counts);
  await assert.rejects(telegram.deleteSession(reader), /Сессия активна/);
  assert.deepEqual(calls, [stale, retired, reader]);
});

test('an unchecked legacy deletion RPC is never used as a fallback', async t => {
  const unchecked = t.mock.fn((_call, reply) => reply(null, {}));
  const { telegram, port } = await fixture(t, {
    deleteSession: unchecked, deleteTarget: unchecked, setParticipation: unchecked,
    setParticipationChecked: (_, reply) => reply({ code: grpc.status.UNIMPLEMENTED }),
  });
  await telegram.configure({ port, token });
  await assert.rejects(telegram.deleteSession({ accountName: 'retired', expectedRevision: 'v1' }), /Обновите Spektr Server/);
  const identity = { accountName: 'reader', expectedUserId: connected.userId };
  await assert.rejects(telegram.deleteTarget({ ...identity, chatId: '-99' }), /Обновите Spektr Server/);
  await assert.rejects(telegram.setParticipation({ ...identity, enabled: false }), /Обновите Spektr Server/);
  assert.equal(unchecked.mock.callCount(), 0);
});

test('target actions preserve the selected session, bigint IDs and retry information over gRPC', async t => {
  const id = '9223372036854775807';
  const chatId = '-9007199254740993';
  const scheduled = { ...target, id, attemptCount: 2, failureReason: 'temporary', nextAttemptAt: '2026-12-10T11:00:00Z' };
  const calls = [];
  const { telegram, port } = await fixture(t, {
    deleteTarget(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      calls.push(call.request);
      reply(null, { id, status: 'removed' });
    },
    leaveMembershipChecked(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      calls.push(call.request);
      reply(null, { id, status: 'removing' });
    },
    retryTarget(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      calls.push(call.request);
      reply(null, scheduled);
    },
  });
  await telegram.configure({ port, token });
  assert.deepEqual(await telegram.deleteTarget({ id, expectedAccountName: '', expectedChatId: chatId }), { id, status: 'removed' });
  const departure = { accountName: 'reader', chatId, expectedUserId: connected.userId };
  assert.deepEqual(await telegram.deleteTarget(departure), { id, status: 'removing' });
  const resumed = await telegram.retryTarget({ id });
  assert.equal(resumed.attemptCount, scheduled.attemptCount);
  assert.equal(resumed.nextAttemptAt, scheduled.nextAttemptAt);
  assert.equal(resumed.failureReason, scheduled.failureReason);
  for (const invalid of ['', '0', '-2', '9223372036854775808', 23]) {
    assert.throws(() => telegram.retryTarget({ id: invalid }), /данные/);
    assert.throws(() => telegram.deleteTarget({ ...departure, expectedUserId: invalid }), /данные/);
    assert.throws(() => telegram.setParticipation({ accountName: 'reader', expectedUserId: invalid, enabled: false }), /данные/);
  }
  assert.throws(() => telegram.deleteTarget({ accountName: 'reader', chatId }), /данные/);
  assert.throws(() => telegram.deleteTarget({ id, expectedUserId: connected.userId }), /данные/);
  assert.throws(() => telegram.deleteTarget({ id, accountName: 'another', chatId }), /данные/);
  assert.throws(() => telegram.deleteTarget({ accountName: 'reader', chatId: '12' }), /группу/);
  assert.deepEqual(calls, [
    { id, selection: 'id', expectedAccountName: '', _expectedAccountName: 'expectedAccountName',
      expectedChatId: chatId, _expectedChatId: 'expectedChatId' },
    departure, { id },
  ]);
});

test('explains why a stale action cannot be applied to a group', async t => {
  const { telegram, port } = await fixture(t, {
    retryTarget: (_, reply) => reply({ code: grpc.status.FAILED_PRECONDITION }),
    deleteTarget: (_, reply) => reply({ code: grpc.status.ABORTED }),
    leaveMembershipChecked: (_, reply) => reply({ code: grpc.status.ABORTED }),
    setParticipationChecked: (_, reply) => reply({ code: grpc.status.ABORTED }),
  });
  await telegram.configure({ port, token });
  await assert.rejects(telegram.retryTarget({ id: '71' }), /Статус группы изменился/);
  await assert.rejects(telegram.deleteTarget({ id: '71' }), /повторите удаление/i);
  const identity = { accountName: 'reader', expectedUserId: connected.userId };
  await assert.rejects(telegram.deleteTarget({ ...identity, chatId: '-72' }), /проверьте аккаунт/i);
  await assert.rejects(telegram.setParticipation({ ...identity, enabled: false }), /проверьте аккаунт/i);
});

test('loads a page of joined or waiting targets for the selected session over authenticated gRPC', async t => {
  const requests = [];
  const joined = { ...target, accountName: 'reader', status: 'joined' };
  const waiting = { ...target, accountName: 'reader', status: 'awaiting_approval' };
  const { telegram, port } = await fixture(t, {
    listSessionTargets(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      requests.push(call.request);
      const row = call.request.category === 'joined' ? joined : waiting;
      reply(null, { targets: [row], nextBeforeId: row.id });
    },
  });
  await telegram.configure({ port, token });
  for (const row of [joined, waiting]) {
    const category = row === joined ? 'joined' : 'waiting';
    const query = { accountName: 'reader', category, beforeId: '9007199254740997', limit: 25 };
    assert.deepEqual(await telegram.listSessionTargets(query), { targets: [row], nextBeforeId: row.id });
    assert.deepEqual(requests.at(-1), query);
  }
  assert.throws(() => telegram.listSessionTargets({ category: 'joined' }), /данные/);
  assert.throws(() => telegram.listSessionTargets({ accountName: 'reader', category: 'all' }), /категорию/);
  assert.throws(() => telegram.listSessionTargets({ accountName: 'reader', category: 'joined', limit: -1 }), /страницы/);
  assert.equal(requests.length, 2);
});

test('restarts with the verified server and coalesces concurrent requests to restore access', async t => {
  const { telegram, store, port, received } = await fixture(t);
  await assert.rejects(telegram.configure({ port, token: 'bad' }));
  assert.equal(store.readServerCredentials(), null);
  const expected = await telegram.configure({ port, token });
  const original = { ip: '127.0.0.1', healthPort: 8080, port, tls: false, token };
  assert.deepEqual(store.readServerCredentials(), original);
  telegram.reset();
  const restarted = createTelegramClient(store);
  t.after(restarted.reset);
  assert.deepEqual(await Promise.all([restarted.restore(), restarted.restore()]), [expected, expected]);
  assert.deepEqual(await restarted.restore(), expected);
  assert.deepEqual(received, [['listSessions', {}], ['listSessions', {}]]);
  assert.deepEqual(await restarted.listSessions(), { sessions: [participating] });
  assert.ok(!JSON.stringify(restarted.state()).includes(token));
  // Even a stale record returned by the store cannot authenticate on a different HTTP endpoint.
  store.saveServerEndpoint({ ip: original.ip, port: 8081 });
  store.readServerCredentials = () => original;
  const switched = await restarted.restore();
  assert.equal(switched.configured, false);
  assert.equal(switched.remembered, false);
  assert.equal(received.length, 3);
});

test('keeps a saved token after a temporary outage and requests a replacement after revocation', async t => {
  let responseCode;
  const { telegram, store, port } = await fixture(t, {
    listSessions(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      if (responseCode) return reply({ code: responseCode, details: 'private response' });
      reply(null, { sessions: [] });
    },
  });
  await telegram.configure({ port, token });
  telegram.reset();
  responseCode = grpc.status.UNAVAILABLE;
  const unavailable = await telegram.restore();
  assert.equal(unavailable.configured, false);
  assert.equal(unavailable.remembered, true);
  assert.equal(unavailable.port, port);
  assert.match(unavailable.restoreError, /Повторите/);
  assert.doesNotMatch(unavailable.restoreError, /private/);
  responseCode = undefined;
  assert.equal((await telegram.restore()).configured, true);
  telegram.reset();
  responseCode = grpc.status.UNAUTHENTICATED;
  const denied = await telegram.restore();
  assert.equal(denied.remembered, false);
  assert.equal(denied.configured, false);
  assert.equal(denied.port, port);
  assert.match(denied.restoreError, /новый токен/);
  assert.equal(store.readServerCredentials(), null);
  responseCode = undefined;
  assert.equal((await telegram.configure({ port, token })).restoreError, '');
});

test('a superseded restore cannot replace credentials from a later manual connection', { timeout: 15_000 }, async t => {
  const slowCall = Promise.withResolvers();
  const { telegram, store, port } = await fixture(t, {
    listSessions(_call, reply) { slowCall.resolve(reply); },
  });
  const other = await fixture(t);
  store.saveServerCredentials({ ip: '127.0.0.1', healthPort: 8080, port, tls: false, token });
  const previous = telegram.restore();
  const reply = await slowCall.promise;
  const manual = await telegram.configure({ port: other.port, token });
  reply({ code: grpc.status.UNAUTHENTICATED });
  await previous;
  assert.deepEqual(telegram.state(), manual);
  assert.equal(store.readServerCredentials().port, other.port);
});

test('retains manual access when its token cannot be saved securely', async t => {
  const { telegram, store, port } = await fixture(t);
  store.saveServerCredentials = () => { throw Error('private storage failure'); };
  const state = await telegram.configure({ port, token });
  assert.equal(state.configured, true);
  assert.equal(state.remembered, false);
  assert.match(state.restoreError, /сохранить токен/);
  assert.doesNotMatch(state.restoreError, /private/);
  assert.deepEqual(await telegram.listSessions(), { sessions: [participating] });
});

test('reports an unsupported session list on older servers without reading the global queue', async t => {
  const { telegram, port, received } = await fixture(t);
  await telegram.configure({ port, token });
  await assert.rejects(telegram.listSessionTargets({ accountName: 'reader', category: 'waiting' }), /Обновите Spektr Server/);
  await assert.rejects(telegram.listSessionMemberships({ accountName: 'reader' }), /Обновите Spektr Server/);
  await assert.rejects(telegram.listSessionErrors({ accountName: 'reader' }), /Обновите Spektr Server.*журнал/);
  await assert.rejects(telegram.getSessionMembership({ accountName: 'reader', chatId: '-202' }), /Обновите Spektr Server/);
  await assert.rejects(telegram.deleteSession({ accountName: 'reader' }), /Обновите Spektr Server/);
  await assert.rejects(telegram.deleteTarget({ id: '1' }), /Обновите Spektr Server/);
  await assert.rejects(telegram.retryTarget({ id: '1' }), /Обновите Spektr Server/);
  assert.deepEqual(received, [['listSessions', {}]]);
});

test('keeps optional membership fields and 64-bit chat IDs intact through the authenticated RPC', async t => {
  const chatId = '-9007199254740997';
  const records = [{ ...participating, joinedCount: 0 }, { ...participating, accountName: 'unsynced' }];
  const { telegram, port } = await fixture(t, {
    listSessions: (_call, reply) => reply(null, { sessions: records }),
    getSessionMembership(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      assert.deepEqual(call.request, { accountName: 'reader', chatId });
      reply(null, { membership: { chatId, title: 'Группа', kind: 'group' }, participantCount: 0, forum: false, source: 'live' });
    },
  });
  await telegram.configure({ port, token });
  const { sessions } = await telegram.listSessions();
  assert.equal(sessions[0].joinedCount, 0);
  assert.equal(Object.hasOwn(sessions[1], 'joinedCount'), false);
  const result = await telegram.getSessionMembership({ accountName: 'reader', chatId });
  assert.equal(result.membership.chatId, chatId);
  assert.equal(result.participantCount, 0);
  assert.equal(result.forum, false);
  assert.equal(Object.hasOwn(result, 'description'), false);
  assert.equal(Object.hasOwn(result, 'verified'), false);
  for (const invalid of [1, '1', '-0', '-001', '-9223372036854775809', 'abc']) {
    assert.throws(() => telegram.getSessionMembership({ accountName: 'reader', chatId: invalid }), /группу/);
  }
});

test('reads a saved Telegram membership page and requests synchronization only when asked', async t => {
  const group = { chatId: '-9007199254740997', title: 'Закрытая группа', username: '', kind: 'group' };
  const channel = { chatId: '-1000000000001', title: 'Новости', username: 'example', kind: 'channel' };
  const answer = {
    memberships: [group, channel], nextBeforeId: channel.chatId, syncedAt: '2026-01-01T12:00:00Z', syncState: 'offline',
  };
  const requests = [];
  const { telegram, port } = await fixture(t, {
    listSessionMemberships(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      requests.push(call.request);
      reply(null, answer);
    },
  });
  await telegram.configure({ port, token });
  const query = { accountName: 'reader', beforeId: '-45029', limit: 25 };
  assert.deepEqual(await telegram.listSessionMemberships(query), answer);
  await telegram.listSessionMemberships({ ...query, refresh: true });
  assert.deepEqual(requests, [{ ...query, refresh: false }, { ...query, refresh: true }]);
  assert.throws(() => telegram.listSessionMemberships({ ...query, refresh: 'yes' }), /обновления/);
});

test('deferred checks cross IPC and gRPC with exact identity, root and direct parent', async t => {
  const input = { accountName: 'reader', userId: '9007199254740993', chatId: '-9007199254740997', afterId: 42 };
  const received = [];
  const { telegram, port } = await fixture(t, {
    listDeferredReplies(call, done) {
      received.push(call.request);
      done(null, { items: [{ messageId: 44, parentId: 40, rootId: 22, stage: 'discussion',
        result: 'denied', rpc: 'CHANNEL_PRIVATE' }], hasMore: true });
    },
  });
  await telegram.configure({ port, token });
  const api = preloadTelegram(telegram);
  const page = await api.listDeferredReplies(input);
  assert.equal(page.items[0].parentId,40);
  assert.equal(page.items[0].rootId,22);
  assert.equal(page.items[0].rpc,'CHANNEL_PRIVATE');
  assert.equal(page.hasMore,true);
  await assert.rejects(async () => api.listDeferredReplies({ ...input, afterId: -1 }));
  assert.deepEqual(received,[input]);
});

test('chat capture crosses IPC and gRPC with exact identities, filter values and explicit pause state', async t => {
  const received = [];
  const scenario = { name: 'Темы', collectionId: '41', minPriority: 3 };
  const { telegram, port } = await fixture(t, {
    listCaptureScenarios(call, done) { done(null, { scenarios: [{ id: '9', ...scenario, usageCount: 2, version: '4' }] }); },
    getChatCapture(call, done) { received.push(call.request); done(null, { memberships: [{ chatId: '-2', kind: 'group', paused: true }] }); },
    saveCaptureScenario(call, done) { received.push(call.request); done(null, { id: '9' }); },
    setChatCapture(call, done) { received.push(call.request); done(null, {}); },
    deleteCaptureScenario(call, done) { received.push(call.request); done(null, {}); },
    listSessionMemberships(call, done) { received.push(call.request); done(null, { snapshotUserId: '31' }); },
  });
  await telegram.configure({ port, token });
  const api = preloadTelegram(telegram);
  const request = { accountName: 'reader', userId: '9007199254740993', chatIds: ['-2', '-9007199254740997'],
    paused: false, scenarioId: '9', expectedScenarioVersion: '9007199254740995', expected: [
      { chatId: '-2', paused: true, scenarioId: '4' },
      { chatId: '-9007199254740997', paused: false, scenarioId: '' },
    ] };
  const [{ usageCount, version }] = (await api.listCaptureScenarios()).scenarios;
  assert.equal(usageCount, 2);
  assert.equal(version, '4');
  const selection = { accountName: request.accountName, userId: request.userId, chatIds: request.chatIds };
  assert.equal((await api.getChatCapture(selection)).memberships[0].paused, true);
  await api.saveCaptureScenario(scenario);
  await api.saveCaptureScenario({ ...scenario, id: '9', version });
  await api.setChatCapture(request);
  await api.deleteCaptureScenario({ id: '9', version });
  await api.listSessionMemberships({ accountName: 'reader', search: '@news', kind: 'channel', capture: 'paused' });
  assert.deepEqual(received, [selection, { ...scenario, id: '', version: '', _minPriority: 'minPriority' },
    { ...scenario, id: '9', version, _minPriority: 'minPriority' },
    { ...request, _paused: 'paused', _scenarioId: 'scenarioId' }, { id: '9', version },
    { accountName: 'reader', search: '@news', kind: 'channel', capture: 'paused', limit: 0, beforeId: '', refresh: false }]);
  for (const bad of [{ paused: 'false' }, { userId: '0' }, { chatIds: [] }, { chatIds: ['42'] }, { scenarioId: 'x' }]) {
    assert.throws(() => telegram.setChatCapture({ ...request, ...bad }));
  }
  assert.throws(() => telegram.saveCaptureScenario({ ...scenario, minPriority: -1 }));
  assert.throws(() => telegram.saveCaptureScenario({ ...scenario, id: '9' }));
  assert.throws(() => telegram.deleteCaptureScenario({ id: '9' }));
  assert.throws(() => telegram.getChatCapture({ ...selection, chatIds: [] }));
  assert.throws(() => telegram.setChatCapture({ ...request, expected: [request.expected[0]] }));
  for (const expectedScenarioVersion of [undefined, '', '0', 2]) {
    assert.throws(() => telegram.setChatCapture({ ...request, expectedScenarioVersion }));
  }
  assert.throws(() => telegram.setChatCapture({ ...request, scenarioId: '' }));
  assert.throws(() => telegram.listSessionMemberships({ accountName: 'reader', kind: 'user' }));
});

test('batch submission preserves line numbers and invitation case, and counts each returned target once', async t => {
  const requests = [];
  const invite = 'https://t.me/+AbCdE';
  const hash = 'AbCdE';
  const deepLink = 'tg://join?invite=' + hash;
  const long = 'я'.repeat(257);
  const { telegram, port } = await fixture(t, {
    addTarget(call, reply) {
      const { reference } = call.request;
      requests.push([reference, call.request.refreshMemberships]);
      if (reference === 'bad!') return reply({ code: grpc.status.INVALID_ARGUMENT, details: 'private details' });
      reply(null, { ...target, reference, id: [invite, hash, deepLink].includes(reference) ? '101' : '100' });
    },
  });
  await telegram.configure({ port, token });
  const result = await telegram.addTargets(' \r\n' + long + '\r\nbad!\r @example \n@example\nhttps://t.me/example\n'
    + [invite, hash, deepLink].join('\n'));
  assert.deepEqual(requests, [['bad!', true], ['@example', true], ['https://t.me/example', false],
    [invite, false], [hash, false], [deepLink, false]]);
  assert.equal(result.accepted, 2);
  assert.equal(result.duplicates, 4);
  assert.equal(result.interrupted, '');
  assert.deepEqual(result.remaining, [long, 'bad!']);
  assert.deepEqual(result.failures.map(({ line, reference }) => [line, reference]), [[2, long], [3, 'bad!']]);
  for (const { message } of result.failures) {
    assert.ok(message.length > 0);
    assert.doesNotMatch(message, /private/);
  }
});

test('a transport failure retains failed and unsubmitted rows and stops further batch requests', async t => {
  const references = [];
  const { telegram, port } = await fixture(t, {
    addTarget(call, reply) {
      const { reference } = call.request;
      references.push(reference);
      if (reference === 'bad') return reply({ code: grpc.status.INVALID_ARGUMENT });
      if (reference === '@second') return reply({ code: grpc.status.UNAVAILABLE, details: 'private details' });
      reply(null, { ...target, reference });
    },
  });
  await telegram.configure({ port, token });
  const result = await telegram.addTargets('@first\nbad\n@second\n@last\n@last');
  assert.deepEqual(references, ['@first', 'bad', '@second']);
  assert.deepEqual(result.remaining, ['bad', '@second', '@last']);
  assert.deepEqual(result.failures.map(failure => failure.line), [2]);
  assert.equal(result.accepted, 1);
  assert.equal(result.duplicates, 1);
  assert.match(result.interrupted, /связаться/);
  assert.doesNotMatch(result.interrupted, /private/);
});

test('reconfiguring the connection during a batch keeps its remaining rows off the replacement server', { timeout: 15_000 }, async t => {
  const second = await fixture(t);
  const started = Promise.withResolvers();
  const { telegram, port } = await fixture(t, {
    addTarget(call) { started.resolve(call.request.reference); },
  });
  await telegram.configure({ port, token });
  const pending = telegram.addTargets('@first\n@second');
  assert.equal(await started.promise, '@first');
  await telegram.configure({ port: second.port, token });
  const result = await pending;
  assert.equal(result.accepted, 0);
  assert.deepEqual(result.remaining, ['@first', '@second']);
  assert.match(result.interrupted, /отменена/);
  assert.deepEqual(second.received, [['listSessions', {}]]);
});

test('keeps a single bidirectional login alive across all four challenges and returns the confirmed session', async t => {
  const kinds = ['PHONE_CODE', 'EMAIL_ADDRESS', 'EMAIL_CODE', 'PASSWORD'];
  const answers = ['12345', 'reader@example.test', '012345', '  secret with spaces  '];
  const messages = [];
  const { telegram, port } = await fixture(t, {
    createSession(call) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
      call.on('data', value => {
        messages.push(value);
        if (messages.length <= kinds.length) call.write({ challenge: { kind: kinds[messages.length - 1] } });
        else { call.write({ connected }); call.end(); }
      });
    },
  });
  await telegram.configure({ port, token });
  const start = { accountName: 'reader', phoneNumber: '+15555550100' };
  let event = await telegram.startLogin(start);
  assert.throws(() => telegram.startLogin(start), /текущий вход/);
  for (const [index, kind] of kinds.entries()) {
    assert.deepEqual(event, { challenge: { kind } });
    event = await telegram.answerLogin({ value: answers[index] });
  }
  assert.deepEqual(event, { connected });
  assert.deepEqual(messages, [
    { payload: 'start', start }, ...answers.map(value => ({ payload: 'answer', answer: { value } })),
  ]);
  assert.throws(() => telegram.answerLogin({ value: 'late' }), /заново/);
});

test('disconnect immediately cancels an in-flight login and restoring the old endpoint requires fresh credentials', { timeout: 15_000 }, async t => {
  const started = Promise.withResolvers();
  const cancelled = Promise.withResolvers();
  const { telegram, port, store } = await fixture(t, {
    createSession(call) {
      call.on('data', started.resolve);
      call.once('cancelled', cancelled.resolve);
    },
  });
  await telegram.configure({ port, token });
  const pending = telegram.startLogin({ accountName: 'reader', phoneNumber: '+10000000000' });
  await started.promise;
  const original = store.readServerEndpoint();
  createServerConnection(store, telegram.refreshEndpoint).disconnect();
  await assert.rejects(pending, /отменена/);
  await cancelled.promise;
  store.saveServerEndpoint(original);
  assert.equal(telegram.state().configured, false);
  assert.throws(() => telegram.answerLogin({ value: 'late' }), /Подключите службу/);
  await assert.rejects(telegram.listSessions(), /Подключите службу/);
});

test('a login rate limit presents only the validated retry interval', async t => {
  const { telegram, port } = await fixture(t, {
    createSession(call) {
      const metadata = new grpc.Metadata();
      metadata.set('spektr-retry-after-seconds', '432');
      call.once('data', () => call.emit('error', { code: grpc.status.RESOURCE_EXHAUSTED, details: 'private', metadata }));
    },
  });
  await telegram.configure({ port, token });
  await assert.rejects(telegram.startLogin({ accountName: 'reader', phoneNumber: '+10000000000' }),
    error => /432/.test(error.message) && !/private/.test(error.message));
});

test('waiting for an answer times out, and an unexpected server error cannot disclose its details', { timeout: 15_000 }, async t => {
  let calls = 0;
  const timedOut = Promise.withResolvers();
  const { telegram, port } = await fixture(t, {
    createSession(call) {
      call.once('data', () => {
        if (++calls === 1) {
          call.once('cancelled', timedOut.resolve);
          call.write({ challenge: { kind: 'PHONE_CODE' } });
        } else {
          call.emit('error', { code: grpc.status.INTERNAL, details: 'sensitive backend info' });
        }
      });
    },
  }, { loginIdleMs: 150 });
  await telegram.configure({ port, token });
  const start = { accountName: 'reader', phoneNumber: '+10000000000' };
  await telegram.startLogin(start);
  await timedOut.promise;
  assert.throws(() => telegram.answerLogin({ value: 'late' }), /истекло/);
  await assert.rejects(telegram.startLogin(start), error =>
    error.message.includes('Служба Telegram') && !error.message.includes('sensitive'));
});

test('remote endpoints require TLS and IPC checks the caller before forwarding any fields', async () => {
  const telegram = createTelegramClient({ readServerEndpoint: () => ({ ip: '192.0.2.10', port: 8080 }) });
  await assert.rejects(telegram.configure({ tls: false, token }), /TLS/);
  assert.deepEqual(telegram.state(), {
    configured: false, ip: '192.0.2.10', port: 50051, tls: true, remembered: false, restoreError: '',
  });
  const handlers = new Map();
  const frame = { url: 'file:///spektr/index.html' };
  const contents = { isDestroyed: () => false, mainFrame: frame };
  registerTelegramIpc({ ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, rendererUrl: frame.url,
    getContents: () => contents, telegram });
  for (const handler of handlers.values()) {
    await assert.rejects(handler({ sender: contents, senderFrame: { ...frame } }), /главному окну/);
  }
  const event = { sender: contents, senderFrame: frame };
  assert.deepEqual(await handlers.get('spektr:telegram:state')(event), { state: telegram.state() });
  const offline = await handlers.get('spektr:telegram:addTargets')(event, '@offline');
  assert.deepEqual(offline.state.remaining, ['@offline']);
  assert.equal(offline.state.accepted, 0);
  assert.match(offline.state.interrupted, /Подключите службу/);
});

test('oversized collection and match filters stop before gRPC while real rate limits keep their message', async t => {
  const delivered = [];
  const { telegram, port } = await fixture(t, {
    saveCollection(call, done) {
      delivered.push(['collection', TelegramSessions.service.SaveCollection.requestSerialize(call.request).length]);
      done(null, {});
    },
    listMatches(call, done) {
      if (call.request.search === 'limited') return done({ code: grpc.status.RESOURCE_EXHAUSTED });
      delivered.push(['matches', TelegramSessions.service.ListMatches.requestSerialize(call.request).length]);
      done(null, { items: [] });
    },
  });
  await telegram.configure({ port, token });
  const collection = 'ю'.repeat(4032);
  const search = 'ю'.repeat(4080);
  await telegram.saveCollection({ name: collection });
  await telegram.saveCollection({ name: collection, id: '1', version: '1' });
  await telegram.listMatches({ collection, limit: 25 });
  await assert.rejects(telegram.listMatches({ search: 'ю'.repeat(4089) + 'x', limit: 25 }), /8 КиБ/);
  await telegram.listMatches({ search, beforeId: connected.userId, limit: 25 });
  assert.equal(delivered.length, 4);
  assert.ok(delivered.every(([, bytes]) => bytes <= 8192));
  assert.deepEqual(delivered.at(-1), ['matches', 8192]);
  await assert.rejects(telegram.saveCollection({ name: collection + 'x' }), /8064/);
  await assert.rejects(telegram.listMatches({ search: search + 'x', limit: 25 }), /8 КиБ/);
  await assert.rejects(telegram.listMatches({ search: 'limited' }), /Повторите попытку позже/);
  assert.equal(delivered.length, 4);
});

test('match labels are restored across page and stream reads only on the same channel', async t => {
  const seen = [];
  let version = 'first';
  let stream = false;
  const { telegram, port } = await fixture(t, {
    listMatches(call, done) {
      const known = call.request.knownCollectionsVersion;
      seen.push(known);
      if (stream) return done({ code: grpc.status.OUT_OF_RANGE });
      done(null, { collectionsVersion: version, collections: known === version ? [] : [version] });
    },
    streamMatch(call) {
      const known = call.request.knownCollectionsVersion;
      if (known !== version) call.write({ collections: [version] });
      call.write({ items: [{ id: '1' }] });
      call.write({ nextBeforeId: '1', collectionsVersion: version });
      call.end();
    },
  });
  const check = async (query = {}) => {
    const page = await telegram.listMatches(query);
    assert.deepEqual(page.collections, [version]);
    assert.equal(Object.hasOwn(page, 'collectionsVersion'), false);
  };
  await telegram.configure({ port, token });
  await check();
  await check({ search: 'filtered' });
  stream = true;
  await check();
  version = 'second';
  await check();
  stream = false;
  await check();
  await telegram.configure({ port, token });
  await check();
  await check({ search: 'ю'.repeat(4080), beforeId: connected.userId, limit: 25 });
  assert.deepEqual(seen, ['', 'first', 'first', 'first', 'second', '', undefined]);
});

test('invalid server statuses and missing membership data are reported as data loss', async t => {
  const { telegram, port } = await fixture(t, {
    cleanSession(_, done) { done(null, { status: 'unexpected' }); },
    getSessionCleanup(_, done) { done(null, { status: 'succeeded' }); },
    listSessionMemberships(_, done) { done(null, { syncState: 'ready', memberships: [{ kind: 'person' }] }); },
    getSessionMembership(_, done) { done(null, { source: 'live' }); },
    listSessionErrors(_, done) { done(null, { nextBeforeId: '-1' }); },
  });
  await telegram.configure({ port, token });
  const account = { accountName: 'reader' };
  for (const request of [
    () => telegram.cleanSession({ ...account, previewId: 'preview' }),
    () => telegram.listSessionMemberships(account),
    () => telegram.getSessionMembership({ ...account, chatId: '-21' }),
    () => telegram.listSessionErrors(account),
  ]) await assert.rejects(request, { publicCode: 'DATA_LOSS' });
  assert.equal((await telegram.getSessionCleanup({ ...account, expectedUserId: '11' })).status, 'succeeded');
});

test('cleanup preview requires the selected Telegram identity and rejects a mismatched reply', async t => {
  const { telegram, port } = await fixture(t, {
    previewSessionCleanupChecked({ request }, done) {
      assert.equal(request.expectedUserId, '11');
      done(null, { accountName: request.accountName, userId: '22', previewId: 'plan' });
    },
  });
  await telegram.configure({ port, token, tls: false });
  assert.throws(() => telegram.previewSessionCleanup({ accountName: 'reader' }));
  await assert.rejects(telegram.previewSessionCleanup({ accountName: 'reader', expectedUserId: '11' }),
    { code: grpc.status.DATA_LOSS });
});

test('a session list version reuses only a snapshot from the same channel', async t => {
  const sent = [];
  const { telegram, port } = await fixture(t, {
    ping(_call, done) { done(null, {}); },
    listSessions({ request }, done) {
      sent.push(request.knownVersion);
      done(null, { version: 'v1', sessions: request.knownVersion ? [] : [participating] });
    },
  });
  const login = () => telegram.configure({ port, token, tls: false });
  await login();
  assert.deepEqual(await telegram.listSessions(), { sessions: [participating] });
  assert.deepEqual(await telegram.listSessions(), { sessions: [participating] });
  await login();
  assert.deepEqual(await telegram.listSessions(), { sessions: [participating] });
  assert.deepEqual(sent, ['', 'v1', '']);
});

test('malformed and NFC-expanded rules are checked before protobuf transmission', async t => {
  const { telegram, port, received } = await fixture(t);
  await telegram.configure({ port, token, tls: false });
  const before = received.length;
  const rule = { kind: 'phrase', value: 'ok', priority: 1 };
  assert.throws(() => telegram.saveRule({ ...rule, value: '\ud800' }));
  assert.throws(() => telegram.saveRule({ ...rule, comment: '\ud800' }));
  await assert.rejects(telegram.saveRule({ ...rule, value: 'x\u0344'.repeat(1650) }), { code: grpc.status.INVALID_ARGUMENT });
  assert.equal(received.length, before);
});
