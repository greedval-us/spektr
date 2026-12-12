import { workspacePolling } from '../config/workspace.js';

// Each visible list owns one timer. Manual refresh waits for an active poll and
// changing the page cancels retries and callbacks belonging to the previous view.
type Task = () => Promise<unknown> | void;

export function createPagePolling(poll: Task, onError: (error: Error, background: boolean) => void, interval: number = workspacePolling.intervalMs) {
  let delay = interval;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<void> | undefined;

  function schedule() {
    if (stopped) return;
    timer = setTimeout(() => {
      if (document.visibilityState === 'visible') void run(poll, true);
      else schedule();
    }, delay);
  }

  function run(task: Task, background: boolean) {
    if (stopped) return Promise.resolve();
    clearTimeout(timer);
    async function execute() {
      if (stopped) return;
      try {
        await task();
        delay = interval;
      } catch (error) {
        if (stopped) return;
        delay = Math.min(2 * delay, workspacePolling.maxDelayMs);
        onError(error instanceof Error ? error : new Error(String(error)), background);
      }
    }
    const work = (pending ? pending.then(execute, execute) : execute()).finally(() => {
      if (pending === work) {
        pending = undefined;
        schedule();
      }
    });
    pending = work;
    return work;
  }

  return {
    refresh(task = poll) {
      return run(task, false);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
