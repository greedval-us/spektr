import { shallowRef, type Ref } from 'vue';

type RequestMode = 'read' | 'write' | 'poll';
type Operation = (current: () => boolean) => Promise<boolean | void>;

export function useSessionRequests(ready: Readonly<Ref<boolean>>, onFailure: () => void) {
  const busy = shallowRef(false);
  const error = shallowRef('');
  let generation = 0;
  let readFailed = false;
  let tail: { mode: RequestMode; work: ReturnType<Operation> } | undefined;

  function reset() {
    ++generation;
    tail = undefined;
    readFailed = false;
    busy.value = false;
    error.value = '';
  }

  function request(operation: Operation, mode: RequestMode = 'write') {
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
        readFailed = false;
      }
      try {
        const result = await operation(current);
        // A poll can recover the list, but cannot tell whether a command succeeded.
        if (current() && readFailed) {
          readFailed = false;
          error.value = '';
        }
        return result;
      } catch (cause) {
        if (!current()) return;
        if (mode === 'poll') throw cause;
        onFailure();
        readFailed = mode === 'read';
        error.value = cause instanceof Error ? cause.message : String(cause);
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
