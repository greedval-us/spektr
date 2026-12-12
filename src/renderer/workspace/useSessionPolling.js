import { nextTick, shallowRef, watch } from 'vue';
import { createPagePolling } from './pagePolling.js';

export function useSessionPolling(store, enabled) {
  const pollError = shallowRef('');
  let polling;
  let initialPoll;

  // Dialogs also depend on this list to notice a closed or replaced account.
  watch(enabled, (active, _, onCleanup) => {
    if (!active) return;
    polling = createPagePolling(() => store.refresh(undefined, true), cause => { pollError.value = cause.message; });
    initialPoll = polling.refresh();
    onCleanup(() => {
      polling.stop();
      polling = undefined;
      initialPoll = undefined;
      pollError.value = '';
    });
  }, { immediate: true });

  watch(() => store.sessions, () => { pollError.value = ''; });

  async function waitForList() {
    // The login form just closed. Let the watcher start its single read before restoring focus.
    await nextTick();
    if (!store.ready) await initialPoll;
  }

  return { pollError, refreshCounts: () => polling?.refresh(), waitForList };
}
