import { RECONNECT } from '../config/transport.js';

/** @param {number} failures @param {string} [approvalCode] */
function nextDelay(failures, approvalCode) {
  if (failures) {
    const cap = Math.min(RECONNECT.initialDelayMs * 2 ** (failures - 1), RECONNECT.maxDelayMs);
    return Math.round(cap * (0.8 + Math.random() * 0.2));
  }
  return approvalCode ? RECONNECT.approvalPollMs : RECONNECT.probeIntervalMs;
}

/** @param {() => void} tick */
export function createReconnectSchedule(tick) {
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  let failures = 0;

  /** @param {number} wait */
  function schedule(wait) {
    clearTimeout(timer);
    timer = setTimeout(tick, wait);
    timer.unref();
  }

  return {
    wake: () => schedule(0),
    cancel() {
      clearTimeout(timer);
      failures = 0;
    },
    /** @param {boolean} failed @param {string} [approvalCode] */
    afterAttempt(failed, approvalCode) {
      failures = failed ? failures + 1 : 0;
      schedule(nextDelay(failures, approvalCode));
    },
  };
}
