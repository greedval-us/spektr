// @ts-check
import { withinAlertHours } from '../shared/alertHours.js';

/** @typedef {import('../shared/desktop.ts').Settings['priorityAlerts']} Channels */
/** @typedef {import('./grpc/wire.ts').WireOutput<'readMatchAlerts'>} Batch */
/** @typedef {{read(afterId: string): Promise<Batch>, beep(): void, show(count: number, highest: number, missed?: boolean): void, checkpoint?(): {cursor: string, save(cursor: string): void} | undefined}} Ports */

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
  /** @type {ReturnType<NonNullable<Ports['checkpoint']>>} */
  #checkpoint;

  /** @param {Ports} ports */
  constructor(ports) { this.#ports = ports; }

  /** @param {Channels} channels */
  configure(channels) {
    const wasEnabled = Object.keys(this.#channels).length > 0;
    this.#channels = channels;
    if (wasEnabled !== (Object.keys(channels).length > 0)) {
      if (wasEnabled) this.#save('');
      this.connect(this.#connected);
    }
  }

  /** @param {boolean} connected */
  connect(connected) {
    this.#connected = connected;
    const generation = ++this.#generation;
    clearTimeout(this.#timer);
    if (!connected || !Object.keys(this.#channels).length) return;
    try {
      this.#checkpoint = this.#ports.checkpoint?.();
    } catch {
      this.#checkpoint = undefined;
    }
    void this.#poll(generation, '');
  }

  /** @param {string} cursor */
  #save(cursor) {
    try {
      this.#checkpoint?.save(cursor);
    } catch {
      console.warn('Не удалось сохранить позицию уведомлений');
    }
  }

  /** @param {number} generation @param {Batch} baseline */
  async #resume(generation, baseline) {
    let cursor = this.#checkpoint?.cursor;
    if (!cursor || BigInt(cursor) >= BigInt(baseline.lastId)) return baseline.lastId;
    let count = 0, highest = 0;
    while (BigInt(cursor) < BigInt(baseline.lastId)) {
      const page = await this.#ports.read(cursor);
      if (generation !== this.#generation) return '';
      if (BigInt(page.lastId) <= BigInt(cursor)) break;
      const summary = alertSummary(page.priorities, this.#channels);
      count += summary.count;
      highest = Math.max(highest, summary.highest);
      cursor = page.lastId;
    }
    if (count && withinAlertHours(baseline.startHour, baseline.endHour)) this.#ports.show(count, highest, true);
    return cursor;
  }

  /** @param {number} generation @param {string} cursor */
  async #poll(generation, cursor) {
    let delay = interval;
    try {
      const batch = await this.#ports.read(cursor);
      if (generation !== this.#generation) return;
      const previous = cursor;
      const next = previous ? batch.lastId : await this.#resume(generation, batch);
      if (generation !== this.#generation) return;
      cursor = next;
      if (previous && BigInt(cursor) > BigInt(previous) && withinAlertHours(batch.startHour, batch.endHour)) {
        const { sound, count, highest } = alertSummary(batch.priorities, this.#channels);
        if (sound) this.#ports.beep();
        if (count) this.#ports.show(count, highest);
      }
      if (cursor !== previous) this.#save(cursor);
    } catch {
      // Keep the cursor across transient RPC failures. Never replay a delivered batch.
      delay = 30_000;
    }
    if (generation === this.#generation) {
      this.#timer = setTimeout(() => void this.#poll(generation, cursor), delay);
    }
  }
}
