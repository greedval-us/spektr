import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, nextTick, shallowRef } from 'vue';
import { parseTargetLines } from '../src/main/grpc/targets.js';
import { targetPresentation } from '../src/renderer/features/targets/targetPresentation.js';
import { useSessionDialogs } from '../src/renderer/features/sessions/useSessionDialogs.ts';
import { cleanupReason, startOrRecoverCleanup, validatePreview, validateProgress } from '../src/renderer/features/sessions/sessionCleanup.ts';
import { useSessionCleanup } from '../src/renderer/features/sessions/useSessionCleanup.ts';
import { workspacePolling } from '../src/renderer/config/workspace.js';
import { queueText } from '../src/renderer/resources/targets.js';

test('target import preserves the first source line across mixed newline styles', () => {
  const { lines, duplicates } = parseTargetLines(' \r\n @a \r@b\n@a\r\n@c');
  assert.deepEqual([...lines], [['@a', 2], ['@b', 3], ['@c', 5]]);
  assert.equal(duplicates, 1);
});

test('target actions distinguish a retry, a removal retry and a pending approval', () => {
  const row = status => targetPresentation({ status, nextCheckAt: 'check', nextAttemptAt: 'retry' });
  assert.equal(row('failed').canRetry, true);
  assert.equal(row('remove_failed').canRetry, false);
  assert.equal(row('remove_failed').removeLabel, queueText.retryLeave);
  assert.equal(row('removing').canRemove, false);
  assert.equal(row('needs_invite').needsInvite, true);
  assert.equal(row('awaiting_approval').scheduledAt, 'check');
  assert.equal(row('assigned').scheduledAt, 'retry');
  assert.equal(row('joining').status, queueText.retryScheduled);
});

test('session dialogs close on changed identity and restore focus only to a connected control', async t => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const session = { accountName: 'reader', userId: '12', connected: true };
  const sessions = shallowRef([session]);
  const focused = [];
  const fallback = shallowRef({ focus: () => focused.push('new') });
  const { dialog, openDialog, closeDialog } = scope.run(() => useSessionDialogs(sessions, fallback));
  const trigger = { isConnected: true, focus: () => focused.push('row') };
  openDialog('groups', session, trigger);
  await closeDialog();
  openDialog('journal', session, trigger);
  trigger.isConnected = false;
  sessions.value = [{ ...session, userId: '13' }];
  await nextTick();
  await nextTick();
  assert.equal(dialog.value, null);
  assert.deepEqual(focused, ['row', 'new']);
});

test('a delete dialog closes on removal or reuse of an offline session name', async t => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const original = { accountName: 'work', connected: false, userId: '', revision: 'first' };
  const sessions = shallowRef([original]);
  const { dialog, openDialog } = scope.run(() => useSessionDialogs(sessions, shallowRef(null)));
  openDialog('delete', original);
  sessions.value = [{ ...original }];
  await nextTick();
  assert.equal(dialog.value.revision, original.revision);
  sessions.value = [{ ...original, revision: 'second' }];
  await nextTick();
  assert.equal(dialog.value, null);
  openDialog('delete', sessions.value[0]);
  sessions.value = [];
  await nextTick();
  assert.equal(dialog.value, null);
});

test('a lost cleanup reply recovers only the same job and never repeats the start', async () => {
  const original = new Error('lost response');
  let starts = 0;
  const api = {
    async cleanSession() { starts++; throw original; },
    async getSessionCleanup({ accountName, jobId }) { return { accountName, jobId, status: 'running' }; },
  };
  const request = { accountName: 'reader', expectedUserId: '73', previewId: '42' };
  assert.equal((await startOrRecoverCleanup(api, request, () => true)).jobId, '42');
  api.getSessionCleanup = async () => ({ accountName: 'reader', jobId: 'other', status: 'running' });
  await assert.rejects(startOrRecoverCleanup(api, request, () => true), error => error === original);
  assert.equal(starts, 2);
});

test('cleanup previews and progress belong to the selected account and job', () => {
  const preview = { accountName: 'reader', previewId: '42', userId: '73' };
  const progress = { accountName: 'reader', jobId: '42', status: 'running' };
  assert.equal(validatePreview(preview, 'reader', '73'), preview);
  assert.throws(() => validatePreview(preview, 'reader', '74'));
  assert.throws(() => validatePreview({ ...preview, userId: '' }, 'reader', '73'));
  assert.throws(() => validatePreview(preview, 'other', '73'));
  assert.throws(() => validatePreview({ accountName: 'reader', userId: '73' }, 'reader', '73'));
  assert.match(cleanupReason({ reasonCode: 'rate_limited', reason: 'legacy' }), /Telegram/);
  assert.equal(cleanupReason({ reasonCode: 'future', reason: 'legacy' }), 'legacy');
  assert.throws(() => validateProgress(progress, 'other', '42'));
  assert.throws(() => validateProgress(progress, 'reader', '43'));
  assert.throws(() => validateProgress({ ...progress, status: 'unknown' }, 'reader', '42'));
  assert.throws(() => validateProgress({ ...progress, status: 'idle' }, 'reader', '42'));
});

test('queued cleanup jobs keep polling the same job until completion without a new preview', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const scope = effectScope();
  const statuses = ['queued', 'running', 'succeeded'];
  const requested = [];
  globalThis.window = { spektrTelegram: {
    async getSessionCleanup(input) {
      assert.equal(input.expectedUserId, '73');
      requested.push(input.jobId);
      return { accountName: 'reader', jobId: '42', status: statuses.shift() };
    },
    previewSessionCleanup: assert.fail,
  } };
  t.after(() => { scope.stop(); delete globalThis.window; });
  const cleanup = scope.run(() => useSessionCleanup('reader', '73', () => {}));
  await cleanup.inspect(true);
  assert.equal(cleanup.progress.value.status, 'queued');
  for (const status of ['running', 'succeeded', 'succeeded']) {
    t.mock.timers.tick(workspacePolling.cleanupIntervalMs);
    await nextTick();
    await nextTick();
    assert.equal(cleanup.progress.value.status, status);
  }
  assert.deepEqual(requested, [undefined, '42', '42']);
  assert.equal(cleanup.pending.value, false);
  assert.equal(cleanup.error.value, '');
});

test('a missing membership offers an explicit retry and never looks like a successful join', () => {
  const row = targetPresentation({ status:'membership_missing', reference:'@group' });
  assert.equal(row.canRetry,true);
  assert.match(row.status,/Участие не подтверждено/);
});
