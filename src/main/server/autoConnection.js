import grpc from '@grpc/grpc-js';
import { RECONNECT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { createDeviceEnrollment } from './deviceEnrollment.js';
import { credentialsRejected } from './grpcClient.js';

function nextDelay(failures, approvalCode) {
  if (failures) return Math.min(RECONNECT.initialDelayMs * 2 ** (failures - 1), RECONNECT.maxDelayMs);
  return approvalCode ? RECONNECT.approvalPollMs : RECONNECT.probeIntervalMs;
}

function sameTarget(previous, next) {
  if (!previous || !next) return previous === next;
  return previous.ip === next.ip && previous.healthPort === next.healthPort &&
    previous.port === next.port && previous.tls === next.tls;
}

export function createAutoConnection({ store, telegram, publish, enroll, approve }) {
  const enrollment = createDeviceEnrollment({ store, enroll, approve });
  let target;
  let controller;
  let timer;
  let message = '';
  let failures = 0;
  let lastPublished;
  let stopped = false;

  function state() {
    const current = telegram.state();
    return { ...current, healthPort: target?.healthPort ?? null,
      port: target?.port ?? current.port, tls: target?.tls ?? current.tls,
      approvalCode: enrollment.approvalCode, restoreError: message || (current.configured ? current.restoreError : '') };
  }

  function notify() {
    const current = state();
    const digest = JSON.stringify(current);
    if (digest !== lastPublished) { lastPublished = digest; publish(current); }
  }

  function cancel() {
    clearTimeout(timer);
    controller?.abort();
    controller = undefined;
    message = '';
    failures = 0;
    telegram.reset();
  }

  function sync() {
    const next = store.readServerTarget();
    if (sameTarget(target, next)) return;
    enrollment.clear();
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

  async function attempt(endpoint, signal) {
    const { configured, remembered } = telegram.state();
    if (configured) return telegram.probe();
    if (remembered) {
      const restored = await telegram.restore();
      if (signal.aborted || restored.configured) return;
      if (restored.remembered) throw new Error(connectionMessages.restoreFailed);
    }
    const token = await enrollment.request(endpoint, signal);
    if (signal.aborted || !token) return;
    await telegram.configure({ port: endpoint.port, tls: endpoint.tls, token });
    if (!signal.aborted) enrollment.clear();
  }

  function recordFailure(error) {
    ++failures;
    if (telegram.state().configured) {
      telegram.reset();
      if (credentialsRejected(error.code)) {
        try { store.clearServerCredentials(); } catch { /* Restore reports inaccessible profile storage. */ }
      }
    }
    message = error.code === grpc.status.UNIMPLEMENTED ? connectionMessages.serverOutdated : connectionMessages.reconnecting;
  }

  async function tick() {
    sync();
    if (stopped || !target || controller) return;
    clearTimeout(timer);
    controller = new AbortController();
    const { signal } = controller;
    try {
      await attempt(target, signal);
      if (signal.aborted) return;
      failures = 0;
      message = '';
    } catch (error) {
      if (signal.aborted) return;
      recordFailure(error);
    }
    controller = undefined;
    notify();
    schedule(nextDelay(failures, enrollment.approvalCode));
  }

  return {
    state, sync, invalidate,
    wake() { sync(); if (!controller) schedule(0); return state(); },
    stop() { stopped = true; cancel(); enrollment.clear(); },
  };
}
