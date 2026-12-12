import grpc from '@grpc/grpc-js';
import { connectOrProbe, handleConnectionFailure } from './connectionAttempt.js';
import { createDeviceEnrollment } from './deviceEnrollment.js';
import { createReconnectSchedule } from './reconnectSchedule.js';

function sameTarget(previous, next) {
  if (!previous || !next) return previous === next;
  return previous.ip === next.ip && previous.healthPort === next.healthPort &&
    previous.port === next.port && previous.tls === next.tls;
}

export function createAutoConnection({ store, telegram, publish, enroll, approve }) {
  const enrollment = createDeviceEnrollment({ store, enroll, approve });
  const schedule = createReconnectSchedule(tick);
  let target;
  let controller;
  let message = '';
  let lastPublished;
  let stopped = false;
  let probeTimedOut = false;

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
    schedule.cancel();
    controller?.abort();
    controller = undefined;
    probeTimedOut = false;
    message = '';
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
    if (target && !stopped) schedule.wake();
  }

  async function tick() {
    sync();
    if (stopped || !target || controller) return;
    controller = new AbortController();
    const { signal } = controller;
    let failed = false;
    try {
      await connectOrProbe(telegram, enrollment, target, signal);
      if (signal.aborted) return;
      probeTimedOut = false;
      message = '';
    } catch (error) {
      if (signal.aborted) return;
      failed = true;
      // A single slow probe must not cancel an active login or unrelated RPCs.
      if (error.code === grpc.status.DEADLINE_EXCEEDED && telegram.state().configured && !probeTimedOut) {
        probeTimedOut = true;
      } else {
        probeTimedOut = false;
        message = handleConnectionFailure(error, telegram, store);
      }
    }
    controller = undefined;
    notify();
    if (target && !stopped) schedule.afterAttempt(failed, enrollment.approvalCode);
  }

  return {
    state, sync, invalidate,
    wake() { sync(); if (target && !stopped && !controller) schedule.wake(); return state(); },
    stop() { stopped = true; cancel(); enrollment.clear(); },
  };
}
