import type { WatchSource } from 'vue';
import type { ConnectedSession } from '../../api/types.ts';
import type { useSessionsStore } from './stores/sessions.ts';
import { nextTick, shallowRef, watch } from 'vue';
import { createPagePolling } from '../../shared/pagePolling.ts';

export function useSessionPolling(store: ReturnType<typeof useSessionsStore>, enabled: WatchSource<boolean>) {
  const pollError = shallowRef('');
  let polling: ReturnType<typeof createPagePolling> | undefined;
  let initialPoll: Promise<void> | undefined;
  let confirmingLogin = false;

  // Dialogs also depend on this list to notice a closed or replaced account.
  watch(enabled, (active, _, onCleanup) => {
    if (!active) return;
    polling = createPagePolling(() => store.refresh(undefined, true), cause => { pollError.value = cause.message; });
    // A foreground read queues behind any unfinished pre-login poll instead of sharing its result.
    initialPoll = polling.refresh(confirmingLogin ? () => store.refresh() : undefined);
    onCleanup(() => {
      polling?.stop();
      polling = undefined;
      initialPoll = undefined;
      pollError.value = '';
    });
  }, { immediate: true });

  watch(() => store.sessions, () => { pollError.value = ''; });

  async function waitForList(connected?: ConnectedSession) {
    // The login form just closed. Let the watcher start its single read before restoring focus.
    confirmingLogin = Boolean(connected);
    await nextTick();
    confirmingLogin = false;
    const owner = polling;
    if (connected || !store.ready) await initialPoll;
    if (connected && owner && owner === polling && !store.error && !pollError.value) store.confirmConnection(connected);
  }

  return { pollError, refreshCounts: () => polling?.refresh(), waitForList };
}
