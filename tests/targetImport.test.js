import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { inspectDraft } from '../src/renderer/features/targets/importDraft.ts';
import { importTargets } from '../src/main/grpc/import-targets.js';
import { desktopKey } from '../src/renderer/api/desktop.ts';
import { importText } from '../src/renderer/resources/targets.js';
import { useTargetImportStore } from '../src/renderer/features/targets/stores/targetImport.ts';
import { fitsTargetImport, targetImportLimits } from '../src/shared/config/targetImport.js';
import { TELEGRAM_LIMIT } from '../src/shared/config/telegram.js';

const { maxLines, maxCodeUnits } = targetImportLimits;

test('a full target list accepts CRLF, a final line break and exact UTF-16 boundaries', async () => {
  const full = '@same\r\n'.repeat(maxLines);
  assert.ok(fitsTargetImport(full));
  assert.ok(fitsTargetImport('😀'.repeat(maxCodeUnits / 2)));
  const result = await importTargets(full, {
    activeChannel: () => ({}), isCurrent: () => true,
    async unary(method, request) {
      assert.equal(method, 'addTargets');
      assert.deepEqual(request.references, ['@same']);
      return { targetIds: ['1'], errorCode: '' };
    },
  });
  assert.equal(result.accepted, 1);
  assert.equal(result.duplicates, maxLines - 1);
});

test('oversized pastes retain the original draft and never enter IPC or trigger partial writes', async t => {
  const pinia = createPinia();
  const addTargets = t.mock.fn(async () => ({ remaining: [] }));
  createApp({}).provide(desktopKey, { targets: { addTargets } }).use(pinia);
  const form = useTargetImportStore(pinia);
  const activeChannel = t.mock.fn();
  const unary = t.mock.fn();
  for (const text of ['@ok\r\n'.repeat(maxLines) + '@last', '@ok\n' + 'x'.repeat(maxCodeUnits - 3)]) {
    form.draft = text;
    await form.submit();
    assert.equal(form.draft, text);
    assert.equal(form.error, importText.tooLarge);
    assert.equal(form.submitting, false);
    assert.equal(form.result, null);
    await assert.rejects(importTargets(text, { activeChannel, unary }), { publicCode: 'INVALID_ARGUMENT' });
  }
  assert.equal(addTargets.mock.callCount(), 0);
  assert.equal(activeChannel.mock.callCount(), 0);
  assert.equal(unary.mock.callCount(), 0);
  form.draft = '@corrected';
  await form.submit();
  assert.equal(form.error, '');
  assert.equal(addTargets.mock.callCount(), 1);
});

test('a server change during incremental parsing cannot redirect unsubmitted references', async t => {
  let channel = {};
  const unary = t.mock.fn();
  const pending = importTargets('@first\n'.repeat(maxLines - 1) + '@last', {
    activeChannel: () => channel, isCurrent: current => current === channel, unary,
  });
  channel = {};
  const result = await pending;
  assert.equal(unary.mock.callCount(), 0);
  assert.deepEqual(result.remaining, ['@first', '@last']);
  assert.equal(result.duplicates, maxLines - 2);
  assert.match(result.interrupted, /отменена/);
});

test('long invalid references are abbreviated only in the error list', async () => {
  const long = 'a'.repeat(TELEGRAM_LIMIT.targetReferenceCodeUnits - 1) + '😀'.repeat(1000);
  const result = await importTargets(long, { activeChannel: () => ({}) });
  assert.deepEqual(result.remaining, [long]);
  const label = importText.failure(result.failures[0]);
  assert.ok(label.isWellFormed());
  assert.ok(label.includes('…') && !label.includes(long));
});

test('stored targets and aliases are skipped while invalid lines stay editable', async () => {
  const result = await importTargets('@old\nt.me/OLD\n@new\nbad!\n@old', {
    activeChannel: () => ({}), isCurrent: () => true,
    async unary() {
      return { targetIds: ['1', '1', '2', ''], duplicateIndexes: [0, 1], errorCode: '' };
    },
  });
  assert.equal(result.accepted, 1);
  assert.equal(result.duplicates, 3);
  assert.deepEqual(result.remaining, ['bad!']);
  assert.equal(result.failures[0].line, 4);
});

test('draft cleanup ignores whitespace and preserves case-sensitive invites', () => {
  const draft = inspectDraft('  +AbC \r\n\n+abc\r+AbC');
  assert.deepEqual([...draft.references], ['+AbC', '+abc']);
  assert.equal(draft.duplicates, 1);
  assert.equal(inspectDraft('x'.repeat(maxCodeUnits + 1)), null);
});
