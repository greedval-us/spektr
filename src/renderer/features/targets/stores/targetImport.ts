import type { TargetsApi } from '../../../api/types.ts';
import { useTargetsApi } from '../../../api/desktop.ts';
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { fitsTargetImport } from '../../../../shared/config/targetImport.js';
import { importText } from '../../../resources/targets.js';
import { useTargetQueueStore } from './targetQueue.ts';

export const useTargetImportStore = defineStore('target-import', () => {
  const api = useTargetsApi();
  const queue = useTargetQueueStore();
  const draft = ref('');
  const submitting = ref(false);
  const result = shallowRef<Awaited<ReturnType<TargetsApi['addTargets']>> | null>(null);
  const error = ref('');
  let generation = 0;

  function reset() {
    ++generation;
    draft.value = '';
    submitting.value = false;
    result.value = null;
    error.value = '';
  }

  async function submit() {
    if (submitting.value) return;
    if (!fitsTargetImport(draft.value)) {
      result.value = null;
      error.value = importText.tooLarge;
      return;
    }
    if (!draft.value.trim()) return;
    const version = generation;
    submitting.value = true;
    error.value = '';
    result.value = null;
    try {
      const reply = await api.addTargets(draft.value);
      if (version !== generation) return;
      draft.value = reply.remaining.join('\n');
      result.value = reply;
      if (reply.accepted) queue.invalidatePages();
    } catch (cause) {
      if (version === generation) error.value = cause instanceof Error ? cause.message : String(cause);
    } finally {
      if (version === generation) submitting.value = false;
    }
  }

  return { draft, submitting, result, error, reset, submit };
});
