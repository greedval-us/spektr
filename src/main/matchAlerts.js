// @ts-check
import { withinAlertHours } from '../shared/alertHours.js';

/** @typedef {import('../shared/desktop.ts').Settings['priorityAlerts']} Channels */
/** @typedef {import('./grpc/wire.ts').WireOutput<'readMatchAlerts'>} Batch */
/** @typedef {{read(afterId: string): Promise<Batch>, beep(): void, show(count: number, highest: number): void}} Ports */

const interval = 5_000;

/** @param {number[]} priorities @param {Channels} channels */
export function alertSummary(priorities, channels) {
  let sound = false;
  let count = 0;
  let highest = 0;
  for (const priority of priorities) {
    const mode = channels[priority];
    if (mode === 'sound' || mode === 'both') sound = true;
    if (mode === 'system' || mode === 'both') {
      count++;
      highest = Math.max(priority, highest);
    }
  }
  return { sound, count, highest };
}

// Main-process polling continues when Chromium throttles a minimized window.
export class MatchAlerts {
  #ports;
  /** @type {Channels} */
  #channels = {};
  /** @type {NodeJS.Timeout | undefined} */
  #timer;
  #connected = false;
  #generation = 0;

  /** @param {Ports} ports */
  constructor(ports) { this.#ports = ports; }

  /** @param {Channels} channels */
  configure(channels) {
    const wasEnabled = Object.keys(this.#channels).length > 0;
    this.#channels = channels;
    if (wasEnabled !== (Object.keys(channels).length > 0)) this.connect(this.#connected);
  }

  /** @param {boolean} connected */
  connect(connected) {
    this.#connected = connected;
    const generation = ++this.#generation;
    clearTimeout(this.#timer);
    if (connected && Object.keys(this.#channels).length) void this.#poll(generation, '');
  }

  /** @param {number} generation @param {string} cursor */
  async #poll(generation, cursor) {
    let delay = interval;
    try {
      const batch = await this.#ports.read(cursor);
      if (generation !== this.#generation) return;
      const previous = cursor;
      cursor = batch.lastId;
      if (previous && BigInt(cursor) > BigInt(previous) && withinAlertHours(batch.startHour, batch.endHour)) {
        const { sound, count, highest } = alertSummary(batch.priorities, this.#channels);
        if (sound) this.#ports.beep();
        if (count) this.#ports.show(count, highest);
      }
    } catch {
      // Keep the cursor across transient RPC failures. Never replay a delivered batch.
      delay = 30_000;
    }
    if (generation === this.#generation) {
      this.#timer = setTimeout(() => void this.#poll(generation, cursor), delay);
    }
  }
}
