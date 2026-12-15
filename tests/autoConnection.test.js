import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import test from 'node:test';
import grpc from '@grpc/grpc-js';
import { ConnectionLifecycle } from '../src/main/connection/connectionLifecycle.js';
import { createAutoConnection } from '../src/main/connection/autoConnection.js';
import { dockerDesktopExecutable } from '../src/main/connection/localDeviceApproval.js';

test('local approval resolves Docker Desktop on the Windows installation drive', () => {
  const expected = 'D:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe';
  assert.equal(dockerDesktopExecutable({ ProgramFiles: 'D:\\Program Files' }), expected);
  assert.equal(dockerDesktopExecutable({ ProgramW6432: 'D:\\Program Files' }), expected);
  assert.equal(dockerDesktopExecutable({ SystemRoot: 'D:\\Windows' }), expected);
  assert.equal(dockerDesktopExecutable({}), null);
  assert.equal(dockerDesktopExecutable({ SPEKTR_DOCKER_DESKTOP_DIR: 'D:\\Apps\\Docker Desktop' }),
    'D:\\Apps\\Docker Desktop\\resources\\bin\\docker.exe');
  for (const path of ['relative', 'D:partial', '\\\\host\\share']) {
    assert.equal(dockerDesktopExecutable({ SPEKTR_DOCKER_DESKTOP_DIR: path }), null);
  }
});

function fixture(t, savedToken = null) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  let endpoint = { ip: '127.0.0.1', port: 3000 };
  let saved = savedToken;
  let pendingProof = null;
  let active = null;
  const calls = [];
  const published = [];
  const network = { up: true, token: 'device-secret', approval: '', canApprove: true, enroll: null };
  const store = {
    readServerTarget: () => endpoint && { ip: endpoint.ip, healthPort: endpoint.port, port: 50052, tls: false },
    clearServerCredentials() { saved = null; },
    readEnrollmentProof: () => pendingProof,
    saveEnrollmentProof(proof) { pendingProof = proof; },
  };
  function state() {
    return { configured: !!active, remembered: !!saved, ip: endpoint?.ip ?? '', port: 50052, tls: false, restoreError: '' };
  }
  function checkToken(token) {
    if (!network.up) throw Object.assign(new Error('offline'), { code: grpc.status.UNAVAILABLE });
    if (token !== network.token) throw Object.assign(new Error('revoked'), { code: grpc.status.UNAUTHENTICATED });
  }
  const telegram = {
    state,
    reset() { active = null; },
    async configure({ token }) {
      calls.push(['configure', endpoint.ip, token]);
      checkToken(token);
      active = saved = token;
      pendingProof = null;
      return state();
    },
    async restore() {
      calls.push(['restore', endpoint.ip]);
      if (network.up && network.token === saved) active = saved;
      else if (network.up) store.clearServerCredentials();
      return state();
    },
    async probe() {
      calls.push(['probe', endpoint.ip]);
      checkToken(active);
    },
    async addTarget() {
      calls.push(['addTarget', endpoint.ip]);
      checkToken(active);
    },
  };
  const manager = createAutoConnection({
    store, telegram, publish: snapshot => {
      if (network.publishFailed) throw new Error('Window not ready');
      published.push(snapshot);
    },
    async enroll(target, proof, signal) {
      calls.push(['enroll', target.ip, proof, signal]);
      if (network.enroll) return network.enroll(target, proof, signal);
      if (!network.up) throw Object.assign(new Error('offline'), { code: grpc.status.UNAVAILABLE });
      return network.approval ? { approvalCode: network.approval } : { token: network.token };
    },
    async approve(target, code) {
      calls.push(['approve', target.ip, code]);
      return network.approve ? network.approve(target) : network.canApprove;
    },
  });
  t.after(manager.stop);
  return {
    manager, network, calls, published, telegram, store,
    async advance(ms) { t.mock.timers.tick(ms); await flush(); },
    switchEndpoint(ip) {
      endpoint = ip && { ip, port: 3000 };
      saved = pendingProof = null;
      manager.sync();
    },
  };
}

test('retries reach their cap, then a successful restore resets the next failure delay', async t => {
  const { manager, network, calls, advance } = fixture(t, 'device-secret');
  network.up = false;
  manager.sync();
  await advance(0);
  for (const delay of [1000, 2000, 4000, 8000, 16000, 30000]) await advance(delay);
  assert.equal(calls.length, 7);
  network.up = true;
  await advance(23999);
  assert.equal(manager.state().configured, false);
  await advance(6001);
  assert.equal(manager.state().configured, true);
  network.up = false;
  await advance(8000);
  assert.equal(manager.state().configured, false);
  network.up = true;
  await advance(1000);
  assert.equal(manager.state().configured, true);
});

test('a temporarily unreadable profile retries at startup and during polling without using a stale channel', async t => {
  const { manager, store, advance, calls, published } = fixture(t, 'device-secret');
  const read = store.readServerTarget;
  const unavailable = () => { throw new Error('private profile path'); };
  store.readServerTarget = unavailable;
  manager.sync();
  assert.equal(published.at(-1).configured, false);
  assert.doesNotMatch(published.at(-1).restoreError, /private/);
  await advance(1000);
  store.readServerTarget = read;
  await advance(1599);
  assert.deepEqual(calls, []);
  await advance(401);
  assert.equal(manager.state().configured, true);

  store.readServerTarget = unavailable;
  await advance(8000);
  assert.equal(manager.state().configured, false);
  store.readServerTarget = read;
  await advance(1000);
  assert.equal(published.at(-1).configured, true);
  assert.equal(published.at(-1).restoreError, '');
  assert.deepEqual(calls.map(([op]) => op), ['restore', 'restore']);
});

test('failures in state reporting or publication release the active attempt and retry the same snapshot', async t => {
  const { manager, network, telegram, advance, published } = fixture(t, 'device-secret');
  manager.sync();
  network.publishFailed = true;
  await advance(0);
  assert.equal(published.at(-1).configured, false);
  network.publishFailed = false;
  await advance(1000);
  assert.equal(published.at(-1).configured, true);
  const state = telegram.state;
  telegram.state = () => { throw new Error('locked'); };
  await advance(8000);
  telegram.state = state;
  await advance(1000);
  assert.equal(published.at(-1).configured, true);
  assert.equal(published.at(-1).restoreError, '');
  manager.stop();
  const count = published.length;
  await advance(120000);
  assert.equal(published.length, count);
});

test('a remembered endpoint connects when the server starts late and recovers after an idle connection drops', async t => {
  const { manager, network, calls, telegram, advance, published } = fixture(t, 'device-secret');
  network.up = false;
  manager.sync();
  await advance(0);
  assert.equal(manager.state().configured, false);
  await advance(1000);
  network.up = true;
  await advance(1599);
  assert.equal(manager.state().configured, false);
  await advance(401);
  assert.equal(manager.state().configured, true);
  network.up = false;
  await assert.rejects(telegram.addTarget(), { code: grpc.status.UNAVAILABLE });
  await advance(8000);
  assert.equal(manager.state().configured, false);
  assert.equal(manager.state().remembered, true);
  network.up = true;
  await advance(1000);
  assert.equal(manager.state().configured, true);
  assert.deepEqual(calls.map(call => call[0]), ['restore', 'restore', 'restore', 'addTarget', 'probe', 'restore']);
  assert.equal(published.at(-1).restoreError, '');
});

test('first-time enrollment keeps the proof through an outage and polls until approval without exposing credentials', async t => {
  const { manager, network, calls, published, advance } = fixture(t);
  network.up = false;
  manager.sync();
  await advance(0);
  network.up = true;
  network.approval = '01AFC9D2';
  await advance(1000);
  assert.equal(manager.state().approvalCode, network.approval);
  await advance(2000);
  network.approval = '';
  await advance(2000);
  assert.equal(manager.state().configured, true);
  assert.equal(manager.state().approvalCode, '');
  const proofs = calls.filter(([kind]) => kind === 'enroll').map(call => call[2]);
  assert.equal(proofs.length, 4);
  assert.equal(new Set(proofs).size, 1);
  assert.match(proofs[0], /^[a-f0-9]{64}$/);
  assert(!JSON.stringify(published).includes(network.token));
  assert(!JSON.stringify(published).includes(proofs[0]));
});

test('a revoked device credential is replaced via enrollment without user token entry', async t => {
  const { manager, network, calls, advance } = fixture(t, 'device-secret');
  manager.sync();
  await advance(0);
  assert.equal(manager.state().configured, true);
  network.token = 'replacement-device-token';
  await advance(8000);
  assert.equal(manager.state().remembered, false);
  await advance(1000);
  assert.equal(manager.state().configured, true);
  assert.deepEqual(calls.filter(([kind]) => kind === 'configure'), [['configure', '127.0.0.1', network.token]]);
});

test('one probe deadline keeps other RPCs alive and a successful retry clears the timeout count', async t => {
  const { manager, telegram, advance } = fixture(t, 'device-secret');
  manager.sync();
  await advance(0);
  const healthy = telegram.probe;
  const timeout = async () => { throw Object.assign(new Error(), { code: grpc.status.DEADLINE_EXCEEDED }); };
  telegram.probe = timeout;
  await advance(8000);
  assert.equal(manager.state().configured, true);
  await telegram.addTarget();
  telegram.probe = healthy;
  await advance(1000);
  telegram.probe = timeout;
  await advance(8000);
  assert.equal(manager.state().configured, true);
  await advance(1000);
  assert.equal(manager.state().configured, false);
  assert.equal(manager.state().remembered, true);
});

test('a renderer reload republishes access and restores immediately while an older probe is still pending', async t => {
  const { manager, telegram, advance, published } = fixture(t, 'device-secret');
  manager.sync();
  await advance(0);
  assert.equal(published.at(-1).configured, true);

  const probe = Promise.withResolvers();
  telegram.probe = () => probe.promise;
  await advance(8000);
  manager.invalidate();
  assert.equal(published.at(-1).configured, false);
  await advance(0);
  assert.equal(published.at(-1).configured, true);

  probe.reject(Object.assign(new Error('obsolete'), { code: grpc.status.UNAUTHENTICATED }));
  await flush();
  assert.equal(manager.state().configured, true);
  assert.equal(manager.state().remembered, true);
});

test('a reload retains the pending device approval when its proof only exists in memory', async t => {
  const { manager, network, calls, store, advance } = fixture(t);
  store.saveEnrollmentProof = () => { throw new Error('locked'); };
  network.approval = 'AABBCCDD';
  manager.sync();
  await advance(0);
  manager.invalidate();
  await advance(0);

  const proofs = calls.filter(([operation]) => operation === 'enroll').map(call => call[2]);
  assert.equal(proofs.length, 2);
  assert.equal(proofs[0], proofs[1]);
  assert.equal(manager.state().approvalCode, network.approval);
});

test('detached connection callbacks stop once, cancel enrollment and ignore a late reply', async t => {
  const { manager, network, advance, calls, telegram, published } = fixture(t);
  const enrolling = Promise.withResolvers();
  network.enroll = () => enrolling.promise;
  const { sync, stop, wake, invalidate, state } = manager;
  assert.equal(sync(), true);
  await advance(0);
  const reset = t.mock.method(telegram, 'reset');
  const count = published.length;
  stop();
  stop();
  assert.equal(calls[0][3].aborted, true);
  assert.equal(sync(), false);
  invalidate();
  wake();
  enrolling.resolve({ token: network.token });
  await advance(120_000);
  assert.equal(reset.mock.callCount(), 1);
  assert.equal(state().configured, false);
  assert.equal(published.length, count);
  assert.deepEqual(calls.map(([action]) => action), ['enroll']);
});

test('an unavailable local Docker approver is retried with the same code at a slower cadence', async t => {
  const { manager, network, calls, advance } = fixture(t);
  network.approval = '9B1683FC';
  network.canApprove = false;
  manager.sync();
  await advance(0);
  for (let i = 0; i < 14; i++) await advance(2000);
  assert.equal(calls.filter(call => call[0] === 'approve').length, 1);
  network.canApprove = true;
  await advance(2000);
  assert.equal(calls.filter(call => call[0] === 'approve').length, 2);
  network.approval = '';
  await advance(2000);
  assert.equal(manager.state().configured, true);
});

test('switching addresses discards delayed enrollment; disconnect cancels scheduled work and invalidates late replies', async t => {
  const { manager, network, advance, calls, switchEndpoint } = fixture(t);
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  network.enroll = target => target.ip === '127.0.0.1' ? first.promise : second.promise;
  manager.sync();
  await advance(0);
  switchEndpoint('127.0.0.2');
  assert(calls[0][3].aborted);
  await advance(0);
  first.resolve({ token: 'old-endpoint' });
  await flush();
  assert.equal(manager.state().ip, '127.0.0.2');
  assert(!manager.state().configured);
  switchEndpoint(null);
  assert(calls[1][3].aborted);
  second.resolve({ token: network.token });
  await advance(120_000);
  assert.deepEqual(calls.map(call => call[0]), ['enroll', 'enroll']);
  assert.equal(manager.state().ip, '');
  assert.equal(manager.state().approvalCode, '');
});

test('a late approval from the previous server cannot suppress retries on the new one', async t => {
  const { manager, network, advance, calls, switchEndpoint } = fixture(t);
  const oldApproval = Promise.withResolvers();
  network.approval = '9B1683FC';
  network.approve = target => target.ip === '127.0.0.1' ? oldApproval.promise : false;
  manager.sync();
  await advance(0);
  switchEndpoint('127.0.0.2');
  await advance(0);
  oldApproval.resolve(true);
  await flush();
  await advance(30_000);
  assert.deepEqual(calls.filter(([method]) => method === 'approve').map(([, ip]) => ip),
    ['127.0.0.1', '127.0.0.2', '127.0.0.2']);
});

test('only the active attempt can finish and a stopped connection cannot restart', () => {
  const state = new ConnectionLifecycle();
  const old = state.begin();
  assert.equal(state.begin(), undefined);
  state.cancel('unavailable');
  assert.equal(old.aborted, true);
  assert.equal(state.begin(), undefined);
  assert.equal(state.recover(), true);
  const next = state.begin();
  const result = { success: false, message: '', probeTimedOut: true };
  assert.equal(state.complete(old, result), false);
  assert.equal(state.probeTimedOut, false);
  assert.equal(state.complete(next, result), true);
  assert.equal(state.probeTimedOut, true);
  state.cancel('stopped');
  state.cancel('idle');
  assert.equal(state.recover(), false);
  assert.equal(state.begin(), undefined);
});
