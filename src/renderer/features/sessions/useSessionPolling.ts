import type { WatchSource } from 'vue';
import type { useSessionsStore } from './stores/sessions.ts';
import { nextTick, shallowRef, watch } from 'vue';
import { createPagePolling } from '../../shared/pagePolling.ts';

export function useSessionPolling(store: ReturnType<typeof useSessionsStore>, enabled: WatchSource<boolean>) {
  const pollError = shallowRef('');
  let polling: ReturnType<typeof createPagePolling> | undefined;
  let initialPoll: Promise<void> | undefined;

  // Dialogs also depend on this list to notice a closed or replaced account.
  watch(enabled, (active, _, onCleanup) => {
    if (!active) return;
    polling = createPagePolling(() => store.refresh(undefined, true), cause => { pollError.value = cause.message; });
    initialPoll = polling.refresh();
    onCleanup(() => {
      polling?.stop();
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
