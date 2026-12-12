import assert from 'node:assert/strict';
import test from 'node:test';
import { localProject } from '../src/main/server/localDeviceApproval.js';
import { ACCOUNT_NAME_PATTERN } from '../src/shared/config/telegram.js';

test('local approval allows only a single explicit Compose project name', () => {
  assert.equal(localProject({}), 'spektr-server');
  assert.equal(localProject({ SPEKTR_COMPOSE_PROJECT: 'my_server-2' }), 'my_server-2');
  for (const name of ['--help', '*', 'abc/def', 'two names']) {
    assert.equal(localProject({ SPEKTR_COMPOSE_PROJECT: name }), null);
  }
});

test('login form rejects reserved device names without banning prefixes', () => {
  const name = new RegExp(`^(?:${ACCOUNT_NAME_PATTERN})$`, 'v');
  for (const value of ['con', 'prn', 'nul', 'aux', 'com1', 'com9', 'lpt1', 'lpt9']) assert.ok(!name.test(value));
  for (const value of ['context', 'aux-2', 'lpt0', 'com10', 'com1_work']) assert.ok(name.test(value));
});
