import { onScopeDispose, ref } from 'vue';
import { workspacePolling } from '../../config/workspace.js';

export function useCleanupPolling(isRunning: () => boolean, checkStatus: () => void) {
  const busy = ref(false);
  const error = ref('');
  let mounted = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function request(operation: () => Promise<void>) {
    if (!mounted || busy.value) return;
    clearTimeout(timer);
    error.value = '';
    busy.value = true;
    try {
      await operation();
    } catch (cause) {
      if (mounted) error.value = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy.value = false;
      if (mounted && isRunning()) {
        timer = setTimeout(checkStatus, error.value ? workspacePolling.cleanupRetryMs : workspacePolling.cleanupIntervalMs);
      }
    }
  }

  onScopeDispose(() => {
    mounted = false;
    clearTimeout(timer);
  });
  return { busy, error, request, isActive: () => mounted };
}
