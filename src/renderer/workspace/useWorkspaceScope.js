import { computed, watch } from 'vue';
import { useSessionsStore } from '../stores/sessions.js';
import { useSessionTargetsStore } from '../stores/sessionTargets.js';
import { useTargetImportStore } from '../stores/targetImport.js';
import { useTargetQueueStore } from '../stores/targetQueue.js';

export function useWorkspaceScope(readAccess) {
  const sessions = useSessionsStore();
  const sessionTargets = useSessionTargetsStore();
  const queue = useTargetQueueStore();
  const targetImport = useTargetImportStore();
  const endpoint = computed(() => {
    const access = readAccess();
    return access?.ip ? JSON.stringify([access.ip, access.healthPort, access.port, access.tls]) : '';
  });
  watch([endpoint, () => Boolean(readAccess()?.configured)], ([key, authorized], [oldKey]) => {
    if (key !== oldKey) targetImport.reset();
    if (key !== oldKey || !authorized) {
      sessions.reset();
      sessionTargets.reset();
      queue.reset();
    }
  }, { flush: 'sync' });
  return endpoint;
}
