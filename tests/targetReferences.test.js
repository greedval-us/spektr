import assert from 'node:assert/strict';
import test from 'node:test';
import grpc from '@grpc/grpc-js';
import { createTargetActions } from '../src/main/grpc/targets.js';

test('queue filters reject invalid inputs and servers that silently ignore them', async () => {
  const actions = createTargetActions({
    async unary(method, input) {
      assert.equal(method, 'listTargets');
      assert.deepEqual(input, { search: 'test', status: 'joined', limit: 3, beforeId: '4' });
      return { targets: [], nextBeforeId: '' };
    },
  });
  assert.throws(() => actions.listTargets({ status: 'unknown' }));
  assert.throws(() => actions.listTargets({ search: 'x'.repeat(257) }));
  await assert.rejects(actions.listTargets({ search: ' test ', status: 'joined', limit: 3, beforeId: '4' }), /Обновите сервер/);
});

const prefix = 't.me/news#';
const boundaryReferences = [
  prefix + 'a'.repeat(246),
  prefix + 'я'.repeat(246),
  prefix + '界'.repeat(246),
  prefix + '😀'.repeat(123),
];

function targetFixture() {
  const sent = [];
  const actions = createTargetActions({
    activeChannel: () => ({}), isCurrent: () => true,
    async unary(method, { reference, references }) {
      if (method === 'addTargets') {
        return { targetIds: references.map(value => String(sent.push(value))), errorCode: '' };
      }
      sent.push(reference);
      return { id: String(sent.length), reference };
    },
  });
  return { actions, sent };
}

test('single target submissions accept 256 UTF-16 code units and reject 257 before RPC', async () => {
  const { actions, sent } = targetFixture();
  for (const reference of boundaryReferences) {
    assert.equal((await actions.addTarget({ reference })).reference, reference);
    assert.throws(() => actions.addTarget({ reference: reference + 'a' }));
  }
  assert.deepEqual(sent, boundaryReferences);
});

test('batch target submissions apply the same UTF-16 limit to each submitted reference', async () => {
  const { actions, sent } = targetFixture();
  const references = boundaryReferences.flatMap(reference => [reference, reference + 'a']);
  const result = await actions.addTargets(references.join('\n'));
  assert.deepEqual(sent, boundaryReferences);
  assert.equal(result.accepted, 4);
  assert.deepEqual(result.failures.map(failure => failure.line), [2, 4, 6, 8]);
  assert.deepEqual(result.remaining, boundaryReferences.map(reference => reference + 'a'));
  assert.equal(result.interrupted, '');
});

test('older servers trigger one batch capability check and reuse the original channel for each accepted reference', async () => {
  const channel = {};
  const requests = [];
  const actions = createTargetActions({
    activeChannel: () => channel,
    isCurrent: current => current === channel,
    async unary(method, payload, current) {
      assert.equal(current, channel);
      requests.push([method, payload.refreshMemberships]);
      if (method === 'addTargets') throw Object.assign(new Error(), { code: grpc.status.UNIMPLEMENTED });
      if (payload.reference === 'bad') throw Object.assign(new Error(), { code: grpc.status.INVALID_ARGUMENT });
      return { id: String(requests.length) };
    },
  });
  const result = await actions.addTargets('bad\n@one\n@two');
  assert.deepEqual(requests, [['addTargets', true], ['addTarget', true], ['addTarget', true], ['addTarget', false]]);
  assert.equal(result.accepted, 2);
  assert.deepEqual(result.remaining, ['bad']);
  assert.equal(result.interrupted, '');
});
