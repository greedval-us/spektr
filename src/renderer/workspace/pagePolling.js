import { workspacePolling } from '../config/workspace.js';

// Each visible list owns one timer. Manual refresh waits for an active poll and
// changing the page cancels retries and callbacks belonging to the previous view.
export function createPagePolling(poll, onError) {
  let delay = workspacePolling.intervalMs;
  let stopped = false;
  let timer;
  let pending;

  function schedule() {
    if (stopped) return;
    timer = setTimeout(() => {
      if (document.visibilityState === 'visible') run(poll, true);
      else schedule();
    }, delay);
  }

  function run(task, background) {
    if (stopped || pending) return pending;
    clearTimeout(timer);
    pending = task().then(() => {
      delay = workspacePolling.intervalMs;
    }).catch(error => {
      if (stopped) return;
      delay = Math.min(2 * delay, workspacePolling.maxDelayMs);
      onError(error, background);
    }).finally(() => {
      pending = undefined;
      schedule();
    });
    return pending;
  }

  return {
    refresh(task = poll) {
      return pending ? pending.then(() => run(task, false)) : run(task, false);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
