import { targetStatus, isRemovalResult } from '../../shared/contracts/targets.js';
import { useTargetsApi } from '../api/desktop.ts';
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { groupPages } from '../config/workspace.js';
import { queueText } from '../resources/targets.js';
import { pageCursors } from './cursorPagination.js';

export const useTargetQueueStore = defineStore('target-queue', () => {
  const api = useTargetsApi();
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
    let path = size === limit ? pageCursors(cursors.value, direction, nextBeforeId.value) : [''];
    let triedPrevious = false;
    for (;;) {
      const result = await api.listTargets({ beforeId: path.at(-1), limit: size });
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
      path = triedPrevious ? [''] : path.slice(0, -1);
      triedPrevious = true;
    }
  }

  async function change(operation, request, retry = false) {
    if (changing.value) return;
    const version = generation.value;
    changing.value = true;
    try {
      const result = await operation();
      if (generation.value !== version) return;
      if (!result || (request.id && result.id !== request.id)) throw new Error(queueText.invalidResult);
      ++requestId;
      if (retry) {
        targets.value = targets.value.map(row => row.id === result.id ? result : row);
      } else {
        if (!isRemovalResult(result.status)) throw new Error(queueText.invalidResult);
        targets.value = result.status === targetStatus.removed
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
    remove: request => change(() => api.deleteTarget(request), request),
    retry: id => change(() => api.retryTarget({ id }), { id }, true),
  };
});
