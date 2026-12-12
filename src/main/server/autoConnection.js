import { connectionMessages } from '../resources/connection.js';
import { attemptConnection } from './connectionAttempt.js';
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
  let profileUnavailable = false;

  function state(snapshot) {
    // A failed profile read must not trigger another one while reporting it.
    const current = profileUnavailable ? { configured: false, remembered: false, ip: target?.ip ?? '' } : telegram.state(snapshot);
    return { ...current, healthPort: target?.healthPort ?? null,
      port: target?.port ?? current.port, tls: target?.tls ?? current.tls,
      approvalCode: profileUnavailable ? '' : enrollment.approvalCode,
      restoreError: profileUnavailable ? connectionMessages.endpointSaveFailed : message || (current.configured ? current.restoreError : '') };
  }

  function notify(snapshot) {
    try {
      const current = state(snapshot);
      const digest = JSON.stringify(current);
      if (digest !== lastPublished) {
        publish(current);
        lastPublished = digest;
      }
      return true;
    } catch {
      // A profile or window may disappear between the probe and publication.
      lastPublished = undefined;
      return false;
    }
  }

  function cancel() {
    schedule.cancel();
    controller?.abort();
    controller = undefined;
    probeTimedOut = false;
    message = '';
    try { telegram.reset(); }
    catch { message = connectionMessages.reconnecting; }
  }

  function sync() {
    if (stopped) return false;
    let snapshot, next;
    try {
      snapshot = store.readConnectionSnapshot?.();
      next = snapshot ? snapshot.target : store.readServerTarget();
    } catch {
      if (!profileUnavailable) cancel();
      profileUnavailable = true;
      notify();
      if (!stopped) schedule.afterAttempt(true);
      return false;
    }
    const recovered = profileUnavailable;
    profileUnavailable = false;
    if (!sameTarget(target, next)) {
      enrollment.clear();
      target = next;
      invalidate();
    } else if (recovered && !target) notify();
    return { snapshot };
  }

  function invalidate() {
    if (stopped) return;
    cancel();
    notify();
    if ((target || profileUnavailable) && !stopped) schedule.wake();
  }

  async function tick() {
    if (controller) return;
    const profile = sync();
    if (!profile || !target || stopped) return;
    const current = new AbortController();
    controller = current;
    let success = false;
    let snapshot;
    try {
      const result = await attemptConnection({ telegram, enrollment, store, snapshot: profile.snapshot }, target, current.signal, probeTimedOut);
      if (controller !== current) return;
      ({ success, probeTimedOut, message, snapshot } = result);
    } catch {
      // Failure handling itself can encounter a locked profile.
      if (controller === current) message = connectionMessages.endpointSaveFailed;
    } finally {
      // A cancelled attempt may finish after a replacement has started.
      if (controller === current) {
        controller = undefined;
        const published = notify(snapshot);
        if (target && !stopped) schedule.afterAttempt(!success || !published, enrollment.approvalCode);
      }
    }
  }

  return {
    state: () => state(), sync: () => Boolean(sync()), invalidate,
    wake() { if (sync() && target && !controller) schedule.wake(); return state(); },
    stop() { stopped = true; cancel(); enrollment.clear(); },
  };
}
