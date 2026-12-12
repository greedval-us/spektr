import assert from 'node:assert/strict';
import test from 'node:test';
import grpc from '@grpc/grpc-js';
import { telegramPages } from '../src/shared/contracts/limits.js';
import { isLegacyOversize } from '../src/main/grpc/legacy-grpc.js';
import { createTelegramCalls } from '../src/main/grpc/telegram-calls.js';

const oversized = { code: grpc.status.RESOURCE_EXHAUSTED, details: 'Received message larger than max (1200 vs 1024)' };

test('legacy retries halve the effective feed page without losing the deadline, filters or validator', async () => {
  const attempts = [];
  const unary = createTelegramCalls({
    async invoke(name, request, deadline) {
      attempts.push({ name, request, deadline });
      if (request.limit !== 1) throw oversized;
      return 'page';
    },
    readMatches: assert.fail, readCatalog: assert.fail,
  });
  const query = { limit: 0, search: 'filter', knownCollectionsVersion: 'v1' };
  assert.equal(await unary('listMatches', query), 'page');
  assert.equal(attempts[1].request.limit, Math.floor(telegramPages.defaultSize / 2));
  for (const { name, request, deadline } of attempts) {
    assert.equal(name, 'listMatches');
    assert.equal(attempts[0].deadline, deadline);
    assert.deepEqual(request, { ...query, limit: request.limit });
  }
  assert.equal(query.limit, 0);
});

test('a failed catalog stream is not cached and the other catalog keeps its own strategy', async () => {
  const methods = [];
  let fail = true;
  const unary = createTelegramCalls({
    async invoke(name) {
      methods.push(name);
      if (name === 'listRules') throw oversized;
      return 'catalog';
    },
    async readCatalog(name) {
      methods.push(name);
      if (fail) throw { code: grpc.status.UNAVAILABLE };
      return 'stream';
    },
    readMatches: assert.fail,
  });
  await assert.rejects(unary('listRules', {}), { code: grpc.status.UNAVAILABLE });
  fail = false;
  assert.equal(await unary('listRules', {}), 'stream');
  assert.equal(await unary('listRules', {}), 'stream');
  assert.equal(await unary('listCaptureScenarios', {}), 'catalog');
  assert.deepEqual(methods, ['listRules', 'streamRules', 'listRules', 'streamRules', 'streamRules', 'listCaptureScenarios']);
});

test('legacy size recovery applies only to grpc-js receive limit errors', () => {
  assert.equal(isLegacyOversize(oversized), true);
  for (const details of ['Rate limited', 'Received message larger than max', 'Received message larger than max (2 vs 3)']) {
    assert.equal(isLegacyOversize({ ...oversized, details }), false);
  }
  assert.equal(isLegacyOversize({ ...oversized, code: grpc.status.UNKNOWN }), false);
});
