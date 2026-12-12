import { connectionMessages } from '../resources/connection.js';
import { attemptConnection } from './connectionAttempt.js';
import { createDeviceEnrollment } from './deviceEnrollment.js';
import { createReconnectSchedule } from './reconnectSchedule.js';

function sameTarget(previous, next) {
  if (!previous || !next) return previous === next;
  return previous.ip === next.ip && previous.healthPort === next.healthPort &&
    previous.port === next.port && previous.tls === next.tls;
}

// Retain only the digest of a successfully published, non-secret view.
function publishChanges(describe, publish) {
  let lastPublished;
  return snapshot => {
    try {
      const current = describe(snapshot);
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
  };
}

class AutoConnection {
  #services;
  #schedule;
  #notify;
  #target;
  #controller;
  #message = '';
  #stopped = false;
  #probeTimedOut = false;
  #profileUnavailable = false;

  constructor(services, publish) {
    this.#services = services;
    this.#schedule = createReconnectSchedule(() => this.#tick());
    this.#notify = publishChanges(snapshot => this.#describe(snapshot), publish);
  }

  // Electron and the IPC handlers receive these methods as detached callbacks.
  state = () => this.#describe();
  sync = () => Boolean(this.#syncProfile());

  wake = () => {
    if (this.#syncProfile() && this.#target && !this.#controller) this.#schedule.wake();
    return this.state();
  };

  invalidate = () => {
    if (this.#stopped) return;
    this.#cancel();
    this.#notify();
    if ((this.#target || this.#profileUnavailable) && !this.#stopped) this.#schedule.wake();
  };

  stop = () => {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#cancel();
    this.#services.enrollment.clear();
  };

  #describe(snapshot) {
    const { telegram, enrollment } = this.#services;
    const target = this.#target;
    // A failed profile read must not trigger another one while reporting it.
    const current = this.#profileUnavailable
      ? { configured: false, remembered: false, ip: target?.ip ?? '' }
      : telegram.state(snapshot);
    return { ...current, healthPort: target?.healthPort ?? null,
      port: target?.port ?? current.port, tls: target?.tls ?? current.tls,
      approvalCode: this.#profileUnavailable ? '' : enrollment.approvalCode,
      restoreError: this.#profileUnavailable ? connectionMessages.endpointSaveFailed
        : this.#message || (current.configured ? current.restoreError : '') };
  }

  #cancel() {
    this.#schedule.cancel();
    this.#controller?.abort();
    this.#controller = undefined;
    this.#probeTimedOut = false;
    this.#message = '';
    try { this.#services.telegram.reset(); }
    catch { this.#message = connectionMessages.reconnecting; }
  }

  #syncProfile() {
    if (this.#stopped) return;
    const { store, enrollment } = this.#services;
    let snapshot, next;
    try {
      snapshot = store.readConnectionSnapshot?.();
      next = snapshot ? snapshot.target : store.readServerTarget();
    } catch {
      if (!this.#profileUnavailable) this.#cancel();
      this.#profileUnavailable = true;
      this.#notify();
      if (!this.#stopped) this.#schedule.afterAttempt(true);
      return;
    }
    const recovered = this.#profileUnavailable;
    this.#profileUnavailable = false;
    if (!sameTarget(this.#target, next)) {
      enrollment.clear();
      this.#target = next;
      this.invalidate();
    } else if (recovered && !this.#target) this.#notify();
    return { snapshot };
  }

  async #tick() {
    if (this.#controller) return;
    const profile = this.#syncProfile();
    if (!profile || !this.#target || this.#stopped) return;
    const current = new AbortController();
    this.#controller = current;
    let result;
    try {
      result = await attemptConnection({ ...this.#services, ...profile }, this.#target, current.signal, this.#probeTimedOut);
    } catch {
      // Failure handling itself can encounter a locked profile.
      result = { success: false, probeTimedOut: this.#probeTimedOut, message: connectionMessages.endpointSaveFailed };
    }
    // A cancelled attempt may finish after a replacement has started.
    if (this.#controller !== current) return;
    this.#controller = undefined;
    this.#probeTimedOut = result.probeTimedOut;
    this.#message = result.message;
    const published = this.#notify(result.snapshot);
    if (this.#target && !this.#stopped) {
      this.#schedule.afterAttempt(!result.success || !published, this.#services.enrollment.approvalCode);
    }
  }
}

export function createAutoConnection({ store, telegram, publish, enroll, approve }) {
  const enrollment = createDeviceEnrollment({ store, enroll, approve });
  return new AutoConnection({ store, telegram, enrollment }, publish);
}
