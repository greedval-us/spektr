import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { workspacePolling } from '../src/renderer/config/workspace.js';
import { createPagePolling } from '../src/renderer/workspace/pagePolling.js';

test('resize and navigation both run in order after a background poll', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.document = { visibilityState: 'visible' };
  t.after(() => { delete globalThis.document; });
  const current = Promise.withResolvers();
  const resize = Promise.withResolvers();
  const calls = [];
  const polling = createPagePolling(() => { calls.push('poll'); return current.promise; }, assert.fail);
  t.after(polling.stop);
  await polling.refresh(async () => {});
  t.mock.timers.tick(workspacePolling.intervalMs);
  const resizing = polling.refresh(async () => { calls.push('resize'); await resize.promise; });
  const navigating = polling.refresh(async () => { calls.push('next'); });
  assert.deepEqual(calls, ['poll']);
  current.resolve();
  await setImmediate();
  assert.deepEqual(calls, ['poll', 'resize']);
  resize.resolve();
  await Promise.all([resizing, navigating]);
  assert.deepEqual(calls, ['poll', 'resize', 'next']);
});

test('the badge has its own interval and resumes that interval after a successful retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.document = { visibilityState: 'visible' };
  t.after(() => { delete globalThis.document; });
  const interval = workspacePolling.unreadIntervalMs;
  let calls = 0;
  const polling = createPagePolling(async () => {
    if (++calls === 1) throw new Error('offline');
  }, () => {}, interval);
  t.after(polling.stop);
  await polling.refresh();
  t.mock.timers.tick(2 * interval - 1);
  assert.equal(calls, 1);
  t.mock.timers.tick(1);
  await setImmediate();
  assert.equal(calls, 2);
  t.mock.timers.tick(interval);
  assert.equal(calls, 3);
});

test('stopping a view discards its queued callbacks', async () => {
  const current = Promise.withResolvers();
  const polling = createPagePolling(() => current.promise, assert.fail);
  const reading = polling.refresh();
  const queued = polling.refresh(() => assert.fail('previous view was stopped'));
  polling.stop();
  current.resolve();
  await Promise.all([reading, queued]);
});
