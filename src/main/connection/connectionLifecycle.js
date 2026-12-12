// @ts-check
/** @import { ConnectionPhase, ConnectionAttempt } from './ports.ts' */

// Own only transitions and cancellation. Transport, persistence and scheduling
// belong to AutoConnection and cannot be touched by a late completion.
export class ConnectionLifecycle {
  /** @type {ConnectionPhase} */
  #state = { kind: 'idle' };
  #probeTimedOut = false;

  get phase() { return this.#state.kind; }
  get unavailable() { return this.phase === 'unavailable'; }
  get stopped() { return this.phase === 'stopped'; }
  get probeTimedOut() { return this.#probeTimedOut; }

  begin() {
    if (this.phase !== 'idle') return;
    const controller = new AbortController();
    this.#state = { kind: 'connecting', controller };
    return controller.signal;
  }

  /** @param {AbortSignal} signal @param {ConnectionAttempt} result */
  complete(signal, result) {
    if (this.#state.kind !== 'connecting' || this.#state.controller.signal !== signal) return false;
    this.#state = { kind: 'idle' };
    this.#probeTimedOut = result.probeTimedOut;
    return true;
  }

  /** @param {'idle' | 'unavailable' | 'stopped'} next */
  cancel(next) {
    if (this.stopped) return;
    const previous = this.#state;
    this.#state = { kind: next };
    this.#probeTimedOut = false;
    if (previous.kind === 'connecting') previous.controller.abort();
  }

  recover() {
    if (!this.unavailable) return false;
    this.#state = { kind: 'idle' };
    return true;
  }
}
