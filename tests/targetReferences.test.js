import assert from 'node:assert/strict';
import test from 'node:test';
import { createTargetActions } from '../src/main/telegram/targets.js';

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
