import { randomBytes } from 'node:crypto';
import grpc from '@grpc/grpc-js';
import { DEFAULT_GRPC_PORT } from '../../shared/config/network.js';
import { APPROVAL_CODE_PATTERN, ENROLLMENT_PROOF_BYTES, RECONNECT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { approveLocalDevice, requestDeviceAccess } from './deviceAccess.js';
import { isLoopback } from './endpoint.js';
import { credentialsRejected } from './grpcClient.js';

export function createAutoConnection({ store, telegram, publish, enroll = requestDeviceAccess, approve = approveLocalDevice }) {
  let target;
  let generation = 0;
  let controller;
  let timer;
  let running;
  let proof;
  let approvalCode = '';
  let localAttempt = '';
  let localRetryAt = 0;
  let message = '';
  let failures = 0;
  let lastPublished;
  let stopped = false;

  function readTarget() {
    const address = store.readServerEndpoint();
    if (!address) return null;
    const transport = store.readServerTransport() ?? store.readServerCredentials();
    const port = transport?.port ?? DEFAULT_GRPC_PORT;
    const tls = transport?.tls ?? !isLoopback(address.ip);
    return { ip: address.ip, healthPort: address.port, port, tls };
  }

  function state() {
    const current = telegram.state();
    return { ...current, healthPort: target?.healthPort ?? null,
      port: target?.port ?? current.port, tls: target?.tls ?? current.tls,
      approvalCode, restoreError: message || (current.configured ? current.restoreError : '') };
  }

  function notify() {
    const current = state();
    const digest = JSON.stringify(current);
    if (digest !== lastPublished) { lastPublished = digest; publish(current); }
  }

  function cancel() {
    ++generation;
    clearTimeout(timer);
    controller?.abort();
    running = undefined;
    message = '';
    failures = 0;
    telegram.reset();
  }

  function clearEnrollment() {
    proof = undefined;
    approvalCode = '';
    localAttempt = '';
    localRetryAt = 0;
  }

  function sync() {
    const next = readTarget();
    if (JSON.stringify(next) === JSON.stringify(target)) return;
    clearEnrollment();
    target = next;
    invalidate();
  }

  function invalidate() {
    if (stopped) return;
    cancel();
    notify();
    schedule(0);
  }

  function schedule(wait) {
    clearTimeout(timer);
    if (!target || stopped) return;
    timer = setTimeout(tick, wait);
    timer.unref();
  }

  async function attempt(id, endpoint, signal) {
    if (telegram.state().configured) {
      await telegram.probe();
      return;
    }
    if (telegram.state().remembered) {
      const restored = await telegram.restore();
      if (id !== generation || restored.configured) return;
      if (restored.remembered) throw new Error('offline');
    }
    if (!proof) {
      proof = store.readEnrollmentProof() ?? randomBytes(ENROLLMENT_PROOF_BYTES).toString('hex');
      try { store.saveEnrollmentProof(proof); } catch { /* Retain the request in memory while the profile is locked. */ }
    }
    const reply = await enroll(endpoint, proof, signal);
    if (id !== generation) return;
    if (reply.token) {
      await telegram.configure({ port: endpoint.port, tls: endpoint.tls, token: reply.token });
      if (id === generation) clearEnrollment();
      return;
    }
    if (!APPROVAL_CODE_PATTERN.test(reply.approvalCode)) throw new Error('Invalid approval response');
    approvalCode = reply.approvalCode;
    if (localAttempt !== approvalCode || Date.now() >= localRetryAt) {
      localAttempt = approvalCode;
      const approved = await approve(endpoint, approvalCode, proof, signal);
      if (id === generation) localRetryAt = approved ? Infinity : Date.now() + RECONNECT.localApprovalRetryMs;
    }
  }

  function nextDelay() {
    if (failures) return Math.min(RECONNECT.initialDelayMs * 2 ** (failures - 1), RECONNECT.maxDelayMs);
    return approvalCode ? RECONNECT.approvalPollMs : RECONNECT.probeIntervalMs;
  }

  function tick() {
    sync();
    if (stopped || !target || running) return;
    clearTimeout(timer);
    const id = generation;
    controller = new AbortController();
    running = attempt(id, target, controller.signal).then(() => {
      if (id !== generation) return;
      failures = 0;
      message = '';
    }).catch(error => {
      if (id !== generation) return;
      ++failures;
      if (telegram.state().configured) {
        telegram.reset();
        if (credentialsRejected(error.code)) {
          try { store.clearServerCredentials(); } catch { /* Restore reports inaccessible profile storage. */ }
        }
      }
      message = error.code === grpc.status.UNIMPLEMENTED ? connectionMessages.serverOutdated : connectionMessages.reconnecting;
    }).finally(() => {
      if (id !== generation) return;
      running = undefined;
      notify();
      schedule(nextDelay());
    });
  }

  return {
    state, sync, invalidate,
    wake() { sync(); if (!running) schedule(0); return state(); },
    stop() { stopped = true; cancel(); clearEnrollment(); },
  };
}
