// @ts-check
import { describeConnection, publishChanges } from './connectionView.js';
import { connectionMessages } from '../resources/connection.js';
import { attemptConnection } from './connectionAttempt.js';
import { ConnectionLifecycle } from './connectionLifecycle.js';
import { createDeviceEnrollment } from './deviceEnrollment.js';
import { createReconnectSchedule } from './reconnectSchedule.js';
import { sameServerAddress, serverAddress } from '../../shared/serverAddress.js';

/** @import { ConnectionOptions, ConnectionServices, Profile, Publish, ServerTarget } from './ports.ts' */

/** @param {ServerTarget | null | undefined} previous @param {ServerTarget | null} next */
function sameTarget(previous, next) {
  if (!previous || !next) return previous === next;
  return sameServerAddress(serverAddress(previous), serverAddress(next));
}

class AutoConnection {
  #services;
  #schedule;
  #notify;
  /** @type {ServerTarget | null | undefined} */
  #target;
  #lifecycle = new ConnectionLifecycle();
  #message = '';

  /** @param {ConnectionServices} services @param {Publish} publish */
  constructor(services, publish) {
    this.#services = services;
    this.#schedule = createReconnectSchedule(() => this.#tick());
    this.#notify = publishChanges(snapshot => this.#describe(snapshot), publish);
  }

  // Electron and the IPC handlers receive these methods as detached callbacks.
  state = () => this.#describe();
  sync = () => Boolean(this.#syncProfile());

  wake = () => {
    if (this.#syncProfile() && this.#target && this.#lifecycle.phase === 'idle') this.#schedule.wake();
    return this.state();
  };

  invalidate = () => {
    if (this.#lifecycle.stopped) return;
    this.#cancel();
    this.#notify();
    if ((this.#target || this.#lifecycle.unavailable) && !this.#lifecycle.stopped) this.#schedule.wake();
  };

  stop = () => {
    if (this.#lifecycle.stopped) return;
    this.#cancel('stopped');
    this.#services.enrollment.clear();
  };

  /** @param {Profile} [snapshot] */
  #describe(snapshot) {
    return describeConnection(this.#services, { target: this.#target, unavailable: this.#lifecycle.unavailable,
      message: this.#message }, snapshot);
  }

  /** @param {'idle' | 'unavailable' | 'stopped'} [next] */
  #cancel(next = this.#lifecycle.unavailable ? 'unavailable' : 'idle') {
    this.#schedule.cancel();
    this.#lifecycle.cancel(next);
    this.#message = '';
    try { this.#services.telegram.reset(); }
    catch { this.#message = connectionMessages.reconnecting; }
  }

  #syncProfile() {
    if (this.#lifecycle.stopped) return;
    const { store, enrollment } = this.#services;
    let snapshot, next;
    try {
      snapshot = store.readConnectionSnapshot?.();
      next = snapshot ? snapshot.target : store.readServerTarget();
    } catch {
      if (!this.#lifecycle.unavailable) this.#cancel('unavailable');
      this.#notify();
      if (!this.#lifecycle.stopped) this.#schedule.afterAttempt(true);
      return;
    }
    const recovered = this.#lifecycle.recover();
    if (!sameTarget(this.#target, next)) {
      enrollment.clear();
      this.#target = next;
      this.invalidate();
    } else if (recovered && !this.#target) this.#notify();
    return { snapshot };
  }

  async #tick() {
    if (this.#lifecycle.phase === 'connecting') return;
    const profile = this.#syncProfile();
    if (!profile || !this.#target || this.#lifecycle.stopped) return;
    const signal = this.#lifecycle.begin();
    if (!signal) return;
    let result;
    try {
      result = await attemptConnection({ ...this.#services, ...profile }, this.#target, signal, this.#lifecycle.probeTimedOut);
    } catch {
      // Failure handling itself can encounter a locked profile.
      result = { success: false, probeTimedOut: this.#lifecycle.probeTimedOut, message: connectionMessages.endpointSaveFailed };
    }
    if (!result || !this.#lifecycle.complete(signal, result)) return;
    this.#message = result.message;
    const published = this.#notify(result.snapshot);
    if (this.#target && !this.#lifecycle.stopped) {
      this.#schedule.afterAttempt(!result.success || !published, this.#services.enrollment.approvalCode);
    }
  }
}

/** @param {ConnectionOptions} options */
export function createAutoConnection({ store, telegram, publish, ...options }) {
  const enrollment = createDeviceEnrollment({ store, ...options });
  return new AutoConnection({ store, telegram, enrollment }, publish);
}
