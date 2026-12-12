import assert from 'node:assert/strict';
import test from 'node:test';
import grpc from '@grpc/grpc-js';
import { loginFields } from '../src/renderer/resources/sessions.js';
import { challengeKinds, TelegramSessions } from '../src/main/telegram/protocol.js';
import { createTelegramChannel } from '../src/main/telegram/channel.js';
import { createCatalogActions } from '../src/main/telegram/rule-catalog.js';

test('the desktop login form covers every supported protobuf challenge', () => {
  assert.deepEqual(new Set(Object.keys(loginFields)), challengeKinds);
});

test('catalog streams preserve versions and totals, reuse the cache, and never publish failed partial reads', async t => {
  const server = new grpc.Server();
  let unaryCalls = 0;
  const oversized = (_, reply) => { unaryCalls++; reply({ code: grpc.status.OUT_OF_RANGE }); };
  server.addService(TelegramSessions.service, {
    listRules: oversized,
    listCaptureScenarios: oversized,
    streamRules(call) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer fixture']);
      const { knownCollectionsVersion, offset } = call.request;
      call.write({ total: 111, collectionsVersion: offset === 2 ? 'bad' : '1', rules: [{ id: '7' }] });
      if (offset === 2) {
        call.emit('error', { code: grpc.status.UNAVAILABLE });
        return;
      }
      if (!knownCollectionsVersion) {
        call.write({ collections: [{ id: '1' }] });
        call.write({ collections: [{ id: '2' }] });
      } else assert.equal(knownCollectionsVersion, '1');
      call.end();
    },
    streamCaptureScenarios(call) {
      call.write({ scenarios: [{ id: '8' }], collections: [{ id: '3' }] });
      call.write({ scenarios: [{ id: '9' }] });
      call.end();
    },
  });
  const port = await new Promise((resolve, reject) => server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(),
    (error, port) => error ? reject(error) : resolve(port)));
  const channel = createTelegramChannel({ ip: '127.0.0.1', port }, 'fixture');
  t.after(() => { channel.close(); server.forceShutdown(); });
  const catalog = createCatalogActions({ activeChannel: () => channel, unary: (method, request) => channel.unary(method, request) });
  const first = await catalog.listRules();
  assert.equal(first.total, 111);
  assert.equal(first.rules[0].id, '7');
  assert.deepEqual(first.collections.map(c => c.id), ['1', '2']);
  await assert.rejects(catalog.listRules({ offset: 2 }), { code: grpc.status.UNAVAILABLE });
  assert.deepEqual((await catalog.listRules({ offset: 1 })).collections, first.collections);
  const capture = await channel.unary('listCaptureScenarios', {});
  assert.deepEqual(capture.scenarios.map(s => s.id), ['8', '9']);
  assert.equal(capture.collections[0].id, '3');
  assert.equal(unaryCalls, 2);
});
