import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { useTargetQueueStore } from './targetQueue.js';

export const useTargetImportStore = defineStore('target-import', () => {
  const queue = useTargetQueueStore();
  const draft = ref('');
  const submitting = ref(false);
  const result = shallowRef(null);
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
    if (submitting.value || !draft.value.trim()) return;
    const version = generation;
    submitting.value = true;
    error.value = '';
    result.value = null;
    try {
      const reply = await window.spektrTelegram.addTargets(draft.value);
      if (version !== generation) return;
      draft.value = reply.remaining.join('\n');
      result.value = reply;
      if (reply.accepted) queue.reset();
    } catch (cause) {
      if (version === generation) error.value = cause.message;
    } finally {
      if (version === generation) submitting.value = false;
    }
  }

  return { draft, submitting, result, error, reset, submit };
});
