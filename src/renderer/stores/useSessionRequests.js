import { shallowRef } from 'vue';

export function useSessionRequests(ready) {
  const busy = shallowRef(false);
  const error = shallowRef('');
  let generation = 0;
  let tail;

  function reset() {
    ++generation;
    tail = undefined;
    busy.value = false;
    error.value = '';
  }

  function request(operation, mode = 'write') {
    // Coalesce adjacent reads only. A read after a queued write must see its result.
    if (mode !== 'write' && tail?.mode === mode) return tail.work;
    const version = generation;
    const current = () => version === generation;
    async function execute() {
      if (!current()) return;
      const foreground = mode !== 'poll' || !ready.value;
      if (foreground) {
        busy.value = true;
        error.value = '';
      }
      try {
        return await operation(current);
      } catch (cause) {
        if (!current()) return;
        if (mode === 'poll') throw cause;
        error.value = cause.message;
      } finally {
        if (current() && foreground) busy.value = false;
      }
    }

    // A rejected poll still releases the queue for the next user action.
    const work = tail ? tail.work.then(execute, execute) : execute();
    tail = { mode, work };
    function release() { if (tail?.work === work) tail = undefined; }
    work.then(release, release);
    return work;
  }

  return { busy, error, request, reset };
}
