import assert from 'node:assert/strict';
import test from 'node:test';
import grpc from '@grpc/grpc-js';
import { MAX_GRPC_REQUEST_BYTES } from '../src/main/config/transport.js';
import { createServerProfile } from '../src/main/settings/serverProfile.js';
import { createTelegramClient } from '../src/main/telegram/client.js';
import { TelegramSessions } from '../src/main/telegram/protocol.js';

async function connect(t, handlers, store = { readServerEndpoint: () => ({ ip: '127.0.0.1', port: 3000 }) }) {
  const server = new grpc.Server();
  const token = 'test-only';
  let lists = 0;
  server.addService(TelegramSessions.service, {
    listSessions(_call, reply) { lists++; reply(null, { sessions: [] }); },
    ...handlers,
  });
  const port = await new Promise((resolve, reject) =>
    server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(),
      (error, value) => error ? reject(error) : resolve(value)));
  const client = createTelegramClient(store);
  t.after(() => { client.reset(); server.forceShutdown(); });
  await client.configure({ port, token });
  return { client, port, lists: () => lists };
}

test('normal RPCs avoid profile I/O and a server switch invalidates pending replies even after switching back', async t => {
  const endpoint = { ip: '127.0.0.1', port: 3000 };
  let data = { serverEndpoint: endpoint };
  let reads = 0;
  const store = createServerProfile({
    read() { reads++; return structuredClone(data); },
    write(next) { data = structuredClone(next); },
  });
  const pending = Promise.withResolvers();
  const { client, lists, port } = await connect(t, {
    ping(_call, reply) { reply(null, {}); },
    listTargets(_call, reply) { pending.resolve(reply); },
  }, store);
  const before = reads;
  await client.listSessions();
  await client.listSessions();
  const result = client.listTargets({});
  const reply = await pending.promise;
  assert.equal(reads, before);
  store.saveServerEndpoint({ ...endpoint, port: 3001 });
  store.saveServerEndpoint(endpoint, { port, tls: false });
  reply(null, { targets: [] });
  await assert.rejects(result, { code: grpc.status.CANCELLED });
  await assert.rejects(client.listSessions(), /Подключите службу/);
  assert.equal(lists(), 2);

  await client.configure({ port, token: 'test-only' });
  store.saveServerEndpoint(endpoint, { port, tls: false });
  await client.listSessions();
  store.saveServerEndpoint(endpoint, { port, tls: true });
  await assert.rejects(client.listSessions(), /Подключите службу/);
  assert.equal(lists(), 3);
});

test('a lightweight authenticated ping verifies access and idle connections, recent RPCs replace probes', async t => {
  let pings = 0;
  const { client, lists } = await connect(t, {
    ping(call, reply) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer test-only']);
      pings++;
      reply(null, {});
    },
  });
  await client.probe();
  assert.equal(pings, 2);
  assert.equal(lists(), 0);
  await client.listSessions();
  await client.probe();
  assert.equal(pings, 2);
  assert.equal(lists(), 1);
});

test('legacy servers need one capability check per connection, never fall back on denied access', async t => {
  let pings = 0;
  const { client, lists } = await connect(t, {
    ping(_call, reply) { pings++; reply({ code: grpc.status.UNIMPLEMENTED }); },
  });
  await client.probe();
  assert.equal(lists(), 2);
  assert.equal(pings, 1);
  await assert.rejects(connect(t, {
    ping(_call, reply) { reply({ code: grpc.status.UNAUTHENTICATED }); },
  }), { code: grpc.status.UNAUTHENTICATED });
});

test('target batches respect count and byte limits and refresh memberships only once', async t => {
  const requests = [];
  const { client } = await connect(t, {
    addTargets({ request }, reply) {
      requests.push(request);
      reply(null, { targetIds: request.references.map(() => '9007199254740993') });
    },
  });
  const lines = Array.from({ length: 101 }, (_, i) => '@example' + i);
  lines.push(...Array.from({ length: 20 }, (_, i) => 't.me/test' + i + '#' + '界'.repeat(240)));
  const result = await client.addTargets(lines.join('\n'));
  assert.equal(result.interrupted, '');
  assert.equal(result.accepted, 1);
  assert.equal(result.duplicates, lines.length - 1);
  assert.deepEqual(requests.flatMap(request => request.references), lines);
  assert.equal(requests[0].references.length, 100);
  assert.ok(requests.length >= 3);
  for (const [i, request] of requests.entries()) {
    assert.equal(request.refreshMemberships, i === 0);
    assert.ok(TelegramSessions.service.AddTargets.requestSerialize(request).length <= MAX_GRPC_REQUEST_BYTES);
  }
});

test('a partial target batch keeps invalid and unconfirmed rows in original order', async t => {
  const { client } = await connect(t, {
    addTargets(_call, reply) { reply(null, { targetIds: ['1', '', '1'], errorCode: 'UNAVAILABLE' }); },
  });
  const result = await client.addTargets('@a\n\nbad!\n@a\nt.me/a\n@b\n@c');
  assert.equal(result.accepted, 1);
  assert.equal(result.duplicates, 2);
  assert.deepEqual(result.failures.map(item => item.line), [3]);
  assert.deepEqual(result.remaining, ['bad!', '@b', '@c']);
  assert.match(result.interrupted, /связаться/);
});

test('a malformed target response leaves the whole unconfirmed batch available for retry', async t => {
  const { client } = await connect(t, {
    addTargets(_call, reply) { reply(null, { targetIds: ['1'] }); },
  });
  const result = await client.addTargets('@a\n@b');
  assert.equal(result.accepted, 0);
  assert.deepEqual(result.remaining, ['@a', '@b']);
  assert.match(result.interrupted, /некорректный/);
});
