import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { workspacePolling } from '../config/workspace.js';
import { cleanupErrors, cleanupTitles as titles } from '../resources/sessionCleanup.js';

export function useSessionCleanup(accountName, onChange) {
  const preview = shallowRef(null);
  const progress = shallowRef(null);
  const confirmation = ref('');
  const busy = ref(false);
  const error = ref('');
  const jobId = ref('');
  const api = window.spektrTelegram;
  const processed = computed(() => progress.value ? progress.value.removed + progress.value.skipped + progress.value.failed : 0);
  let mounted = true;
  let timer;

  async function request(operation) {
    if (busy.value) return;
    clearTimeout(timer);
    error.value = '';
    busy.value = true;
    try {
      await operation();
    } catch (cause) {
      if (mounted) error.value = cause.message;
    } finally {
      busy.value = false;
      if (mounted && progress.value?.status === 'running') {
        timer = setTimeout(checkStatus, error.value ? workspacePolling.cleanupRetryMs : workspacePolling.cleanupIntervalMs);
      }
    }
  }

  function showProgress(result) {
    if (!mounted) return;
    if (result.accountName !== accountName || !result.jobId || !Object.hasOwn(titles, result.status) ||
        (jobId.value && jobId.value !== result.jobId)) throw new Error(cleanupErrors.status);
    if (result.status !== progress.value?.status || result.jobId !== progress.value?.jobId) onChange();
    progress.value = result;
    jobId.value = result.jobId;
    preview.value = null;
  }

  async function readPreview() {
    const result = await api.previewSessionCleanup({ accountName });
    if (!mounted) return;
    if (result.accountName !== accountName || !result.previewId) throw new Error(cleanupErrors.preview);
    preview.value = result;
  }

  function inspect(fresh = false) {
    return request(async () => {
      confirmation.value = '';
      jobId.value = '';
      preview.value = null;
      progress.value = null;
      const current = await api.getSessionCleanup({ accountName });
      if (!mounted) return;
      if (current.status === 'running' || (!fresh && current.status !== 'idle')) showProgress(current);
      else await readPreview();
    });
  }

  function checkStatus() {
    return request(async () => {
      const result = await api.getSessionCleanup({ accountName, jobId: jobId.value });
      showProgress(result);
    });
  }

  function startCleanup() {
    if (!preview.value || confirmation.value !== accountName) return;
    return request(async () => {
      jobId.value = preview.value.previewId;
      preview.value = null;
      confirmation.value = '';
      try {
        const result = await api.cleanSession({ accountName, previewId: jobId.value });
        showProgress(result);
      } catch (cause) {
        if (!mounted) return;
        // The server may already be working even if its initial reply did not arrive.
        try {
          const result = await api.getSessionCleanup({ accountName, jobId: jobId.value });
          showProgress(result);
        } catch {
          throw cause;
        }
      }
    });
  }

  onScopeDispose(() => {
    mounted = false;
    clearTimeout(timer);
  });
  return { preview, progress, confirmation, busy, error, jobId, processed, inspect, checkStatus, startCleanup };
}
