import { useSessionsApi } from '../api/desktop.ts';
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { workspacePolling } from '../config/workspace.js';
import { startOrRecoverCleanup, validatePreview, validateProgress } from './sessionCleanup.js';

export function useSessionCleanup(accountName, onChange) {
  const api = useSessionsApi();
  const preview = shallowRef(null);
  const progress = shallowRef(null);
  const confirmation = ref('');
  const busy = ref(false);
  const error = ref('');
  const jobId = ref('');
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
    if (result.status !== progress.value?.status || result.jobId !== progress.value?.jobId) onChange();
    progress.value = result;
    jobId.value = result.jobId;
    preview.value = null;
  }

  async function readPreview() {
    const result = await api.previewSessionCleanup({ accountName });
    if (!mounted) return;
    preview.value = validatePreview(result, accountName);
  }

  function inspect(fresh = false) {
    return request(async () => {
      confirmation.value = '';
      jobId.value = '';
      preview.value = null;
      progress.value = null;
      const current = await api.getSessionCleanup({ accountName });
      if (!mounted) return;
      if (current.status === 'running' || (!fresh && current.status !== 'idle')) {
        showProgress(validateProgress(current, accountName));
      } else await readPreview();
    });
  }

  function checkStatus() {
    return request(async () => {
      const result = await api.getSessionCleanup({ accountName, jobId: jobId.value });
      if (mounted) showProgress(validateProgress(result, accountName, jobId.value));
    });
  }

  function startCleanup() {
    if (!preview.value || confirmation.value !== accountName) return;
    return request(async () => {
      jobId.value = preview.value.previewId;
      preview.value = null;
      confirmation.value = '';
      const result = await startOrRecoverCleanup(api, { accountName, previewId: jobId.value }, () => mounted);
      showProgress(result);
    });
  }

  onScopeDispose(() => {
    mounted = false;
    clearTimeout(timer);
  });
  return { preview, progress, confirmation, busy, error, jobId, processed, inspect, checkStatus, startCleanup };
}
