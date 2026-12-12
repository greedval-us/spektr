// @ts-check
import { describeConnection, publishChanges } from './connectionView.js';
import { connectionMessages } from '../resources/connection.js';
import { attemptConnection } from './connectionAttempt.js';
import { createDeviceEnrollment } from './deviceEnrollment.js';
import { createReconnectSchedule } from './reconnectSchedule.js';
import { sameServerAddress, serverAddress } from '../../shared/serverAddress.js';

/** @import { ConnectionOptions, ConnectionPhase, ConnectionServices, Profile, Publish, ServerTarget } from './ports.ts' */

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
  /** @type {ConnectionPhase} */
  #phase = { kind: 'idle' };
  #message = '';
  #probeTimedOut = false;

  get #stopped() { return this.#phase.kind === 'stopped'; }
  get #profileUnavailable() { return this.#phase.kind === 'unavailable'; }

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
    if (this.#syncProfile() && this.#target && this.#phase.kind === 'idle') this.#schedule.wake();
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
    this.#cancel('stopped');
    this.#services.enrollment.clear();
  };

  /** @param {Profile} [snapshot] */
  #describe(snapshot) {
    return describeConnection(this.#services, { target: this.#target, unavailable: this.#profileUnavailable,
      message: this.#message }, snapshot);
  }

  /** @param {'idle' | 'unavailable' | 'stopped'} [next] */
  #cancel(next = this.#profileUnavailable ? 'unavailable' : 'idle') {
    const previous = this.#phase;
    this.#phase = { kind: next };
    this.#schedule.cancel();
    if (previous.kind === 'connecting') previous.controller.abort();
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
      if (!this.#profileUnavailable) this.#cancel('unavailable');
      this.#notify();
      if (!this.#stopped) this.#schedule.afterAttempt(true);
      return;
    }
    const recovered = this.#profileUnavailable;
    if (recovered) this.#phase = { kind: 'idle' };
    if (!sameTarget(this.#target, next)) {
      enrollment.clear();
      this.#target = next;
      this.invalidate();
    } else if (recovered && !this.#target) this.#notify();
    return { snapshot };
  }

  async #tick() {
    if (this.#phase.kind === 'connecting') return;
    const profile = this.#syncProfile();
    if (!profile || !this.#target || this.#stopped) return;
    const current = new AbortController();
    this.#phase = { kind: 'connecting', controller: current };
    let result;
    try {
      result = await attemptConnection({ ...this.#services, ...profile }, this.#target, current.signal, this.#probeTimedOut);
    } catch {
      // Failure handling itself can encounter a locked profile.
      result = { success: false, probeTimedOut: this.#probeTimedOut, message: connectionMessages.endpointSaveFailed };
    }
    // A cancelled attempt may finish after a replacement has started.
    if (this.#phase.kind !== 'connecting' || this.#phase.controller !== current || !result) return;
    this.#phase = { kind: 'idle' };
    this.#probeTimedOut = result.probeTimedOut;
    this.#message = result.message;
    const published = this.#notify(result.snapshot);
    if (this.#target && !this.#stopped) {
      this.#schedule.afterAttempt(!result.success || !published, this.#services.enrollment.approvalCode);
    }
  }
}

/** @param {ConnectionOptions} options */
export function createAutoConnection({ store, telegram, publish, ...options }) {
  const enrollment = createDeviceEnrollment({ store, ...options });
  return new AutoConnection({ store, telegram, enrollment }, publish);
}
