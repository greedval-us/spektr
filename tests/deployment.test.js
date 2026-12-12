import assert from 'node:assert/strict';
import test from 'node:test';
import { findApprovalContainer, localProject } from '../src/main/connection/localDeviceApproval.js';
import { DEFAULT_GRPC_PORT, DEFAULT_HEALTH_PORT } from '../src/shared/config/network.js';
import { ACCOUNT_NAME_PATTERN } from '../src/shared/config/telegram.js';

test('local approval allows only a single explicit Compose project name', () => {
  assert.equal(localProject({}), 'spektr-server');
  assert.equal(localProject({ SPEKTR_COMPOSE_PROJECT: 'my_server-2' }), 'my_server-2');
  for (const name of ['--help', '*', 'abc/def', 'two names']) {
    assert.equal(localProject({ SPEKTR_COMPOSE_PROJECT: name }), null);
  }
});

test('local approval selects one running container by labels and verifies its ID and both loopback bindings', async () => {
  const id = 'aa'.repeat(32);
  const other = 'bb'.repeat(32);
  const target = { ip: '127.0.0.1', healthPort: 3200, port: 51234 };
  const bindings = {
    [DEFAULT_HEALTH_PORT + '/tcp']: [{ HostIp: target.ip, HostPort: String(target.healthPort) }],
    [DEFAULT_GRPC_PORT + '/tcp']: [{ HostIp: target.ip, HostPort: String(target.port) }],
  };
  const details = `${id} local server ${JSON.stringify(bindings)}`;
  const calls = [];
  const selected = await findApprovalContainer(target, 'local', async (...args) => {
    calls.push(args);
    return args[0] === 'ps' ? id + '\r\n' : details;
  });
  assert.equal(selected, id);
  assert.deepEqual(calls[0], ['ps', '--no-trunc', '--quiet', '--filter', 'status=running',
    '--filter', 'label=com.docker.compose.project=local', '--filter', 'label=com.docker.compose.service=server']);
  assert.equal(calls[1][0], 'inspect');
  assert.equal(calls[1].at(-1), id);
  for (const listing of ['', 'short', id + '\n' + other]) {
    assert.equal(await findApprovalContainer(target, 'local', async command => {
      assert.equal(command, 'ps');
      return listing;
    }), null);
  }
  for (const invalid of [details.replace(id, other), details.replace('local', 'other'), details.replace('server', 'db'),
    details.replace('3200', '3201'), details.replace('51234', '51235'), details.replace('127.0.0.1', '0.0.0.0')]) {
    assert.equal(await findApprovalContainer(target, 'local', async command => command === 'ps' ? id : invalid), null);
  }
  const unexpected = () => assert.fail('Must not contact Docker');
  assert.equal(await findApprovalContainer({ ...target, ip: '192.0.2.1' }, 'local', unexpected), null);
  assert.equal(await findApprovalContainer(target, null, unexpected), null);
});

test('login form rejects reserved device names without banning prefixes', () => {
  const name = new RegExp(`^(?:${ACCOUNT_NAME_PATTERN})$`, 'v');
  for (const value of ['con', 'prn', 'nul', 'aux', 'com1', 'com9', 'lpt1', 'lpt9']) assert.ok(!name.test(value));
  for (const value of ['context', 'aux-2', 'lpt0', 'com10', 'com1_work']) assert.ok(name.test(value));
});
