import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { groupPages } from '../config/workspace.js';
import { queueText } from '../resources/targets.js';

export const useTargetQueueStore = defineStore('target-queue', () => {
  const targets = shallowRef([]);
  const cursors = shallowRef(['']);
  const pageNumber = computed(() => cursors.value.length);
  const nextBeforeId = ref('');
  const loaded = ref(false);
  const changing = ref(false);
  const generation = ref(0);
  let limit = groupPages.regular;
  let requestId = 0;

  function reset() {
    ++generation.value;
    ++requestId;
    targets.value = [];
    cursors.value = [''];
    nextBeforeId.value = '';
    loaded.value = false;
    changing.value = false;
  }

  async function readPage(direction = 'current', size = limit) {
    const id = ++requestId;
    let path = size === limit ? cursors.value : [''];
    if (direction === 'next' && size === limit && nextBeforeId.value) path = [...path, nextBeforeId.value];
    if (direction === 'previous' && path.length > 1) path = path.slice(0, -1);
    for (;;) {
      const result = await window.spektrTelegram.listTargets({ beforeId: path.at(-1), limit: size });
      if (id !== requestId) return;
      if (result.targets.length || path.length === 1) {
        limit = size;
        targets.value = result.targets;
        nextBeforeId.value = result.nextBeforeId;
        cursors.value = path;
        loaded.value = true;
        return;
      }
      // Removals on another client can empty the current page between polls.
      path = path.slice(0, -1);
    }
  }

  async function change(method, request) {
    if (changing.value) return;
    const version = generation.value;
    changing.value = true;
    try {
      const result = await window.spektrTelegram[method](request);
      if (generation.value !== version) return;
      if (!result || (request.id && result.id !== request.id)) throw new Error(queueText.invalidResult);
      ++requestId;
      if (method === 'retryTarget') {
        targets.value = targets.value.map(row => row.id === result.id ? result : row);
      } else {
        if (!['removed', 'removing', 'remove_failed'].includes(result.status)) throw new Error(queueText.invalidResult);
        targets.value = result.status === 'removed'
          ? targets.value.filter(row => row.id !== result.id)
          : targets.value.map(row => row.id === result.id ? { ...row, status: result.status } : row);
      }
      return result;
    } catch (error) {
      if (version === generation.value) throw error;
    } finally {
      if (version === generation.value) changing.value = false;
    }
  }

  return {
    targets, nextBeforeId, loaded, changing, pageNumber, generation, reset, readPage,
    remove: request => change('deleteTarget', request),
    retry: id => change('retryTarget', { id }),
  };
});
