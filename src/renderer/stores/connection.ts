import type { Access } from '../api/types.ts';
import { useConnectionApi } from '../api/desktop.ts';
import { defineStore } from 'pinia';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { connectionText } from '../resources/settings.js';

export const useConnectionStore = defineStore('connection', () => {
  const api = useConnectionApi();
  const access = shallowRef<Access | null>(null);
  const accessError = ref('');
  const restoring = ref(true);
  let revision = 0;
  let restoreRequest: Promise<void> | undefined;
  let unsubscribe: (() => void) | undefined;

  function acceptAccess(state: Access) {
    revision++;
    access.value = state;
    accessError.value = '';
  }

  async function readAccess(read: () => Promise<Access>, failureMessage: string) {
    const request = ++revision;
    try {
      const state = await read();
      if (request === revision) acceptAccess(state);
    } catch {
      if (request === revision) accessError.value = failureMessage;
    }
  }

  function refresh() {
    return readAccess(() => api.state(), connectionText.checkFailed);
  }

  function restore() {
    if (restoreRequest) return restoreRequest;
    restoring.value = true;
    const current = readAccess(() => api.restore(), connectionText.restoreFailed)
      .finally(() => {
        if (restoreRequest === current) {
          restoring.value = false;
          restoreRequest = undefined;
        }
      });
    restoreRequest = current;
    return restoreRequest;
  }

  function start() {
    if (unsubscribe) return restoreRequest;
    unsubscribe = api.onAccessChanged(acceptAccess);
    window.addEventListener('online', restore);
    return restore();
  }

  function stop() {
    if (!unsubscribe) return;
    revision++;
    restoreRequest = undefined;
    restoring.value = false;
    unsubscribe();
    unsubscribe = undefined;
    window.removeEventListener('online', restore);
  }

  onScopeDispose(stop);
  return { access, accessError, restoring, refresh, restore, start, stop };
});
