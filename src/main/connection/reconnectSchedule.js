import { RECONNECT } from '../config/transport.js';

function nextDelay(failures, approvalCode) {
  if (failures) return Math.min(RECONNECT.initialDelayMs * 2 ** (failures - 1), RECONNECT.maxDelayMs);
  return approvalCode ? RECONNECT.approvalPollMs : RECONNECT.probeIntervalMs;
}

export function createReconnectSchedule(tick) {
  let timer;
  let failures = 0;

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
    afterAttempt(failed, approvalCode) {
      failures = failed ? failures + 1 : 0;
      schedule(nextDelay(failures, approvalCode));
    },
  };
}
