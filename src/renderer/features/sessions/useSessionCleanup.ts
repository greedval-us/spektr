import { useSessionsApi } from '../../api/desktop.ts';
import { cleanupStatuses, isCleanupActive } from '../../../shared/contracts/transport.js';
import { computed, ref, shallowRef } from 'vue';
import type { CleanupPreview } from '../../api/types.ts';
import { useCleanupPolling } from './useCleanupPolling.ts';
import { startOrRecoverCleanup, validatePreview, validateProgress } from './sessionCleanup.ts';

export function useSessionCleanup(accountName: string, expectedUserId: string, onChange: () => void) {
  const api = useSessionsApi();
  const preview = shallowRef<CleanupPreview | null>(null);
  const progress = shallowRef<ReturnType<typeof validateProgress> | null>(null);
  const confirmation = ref('');
  const jobId = ref('');
  const processed = computed(() => progress.value ? progress.value.removed + progress.value.skipped + progress.value.failed : 0);
  const pending = computed(() => isCleanupActive(progress.value?.status));
  const { busy, error, request, isActive } = useCleanupPolling(() => pending.value, checkStatus);

  function showProgress(result: ReturnType<typeof validateProgress>) {
    if (!isActive()) return;
    if (result.status !== progress.value?.status || result.jobId !== progress.value?.jobId) onChange();
    progress.value = result;
    jobId.value = result.jobId;
    preview.value = null;
  }

  async function readPreview() {
    const result = await api.previewSessionCleanup({ accountName, expectedUserId });
    if (!isActive()) return;
    preview.value = validatePreview(result, accountName, expectedUserId);
  }

  function inspect(fresh = false) {
    return request(async () => {
      confirmation.value = '';
      jobId.value = '';
      preview.value = null;
      progress.value = null;
      const current = await api.getSessionCleanup({ accountName, expectedUserId });
      if (!isActive()) return;
      if (isCleanupActive(current.status) || (!fresh && current.status !== cleanupStatuses.idle)) {
        showProgress(validateProgress(current, accountName));
      } else await readPreview();
    });
  }

  function checkStatus(): Promise<void> {
    return request(async () => {
      const result = await api.getSessionCleanup({ accountName, expectedUserId, jobId: jobId.value });
      if (isActive()) showProgress(validateProgress(result, accountName, jobId.value));
    });
  }

  function startCleanup() {
    if (!preview.value || confirmation.value !== accountName) return;
    const { previewId } = preview.value;
    return request(async () => {
      jobId.value = previewId;
      preview.value = null;
      confirmation.value = '';
      const result = await startOrRecoverCleanup(api, { accountName, expectedUserId, previewId }, isActive);
      if (result) showProgress(result);
    });
  }

  return { preview, progress, confirmation, busy, error, jobId, processed, pending, inspect, checkStatus, startCleanup };
}
