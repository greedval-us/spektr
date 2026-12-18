import type { Target, DeleteTarget } from '../../../api/types.ts';
import { targetStatus, isRemovalResult } from '../../../../shared/contracts/targets.js';
import { useTargetsApi } from '../../../api/desktop.ts';
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { groupPages } from '../../../config/workspace.js';
import { queueText } from '../../../resources/targets.js';
import { pageCursors, type PageDirection } from '../../../shared/cursorPagination.ts';
import { reconcileRows } from '../../../shared/reconcileRows.ts';

function checkedRemoval(result: Pick<Target, 'id' | 'status'>) {
  if (!result || !isRemovalResult(result.status)) throw new Error(queueText.invalidResult);
  return { id: result.id, status: result.status };
}

export type RemovalResult = ReturnType<typeof checkedRemoval>;

export const useTargetQueueStore = defineStore('target-queue', () => {
  const api = useTargetsApi();
  const targets = shallowRef<Target[]>([]);
  const cursors = shallowRef(['']);
  const pageNumber = computed(() => cursors.value.length);
  const nextBeforeId = ref('');
  const loaded = ref(false);
  const changing = ref(false);
  const generation = ref(0);
  let limit: number = groupPages.regular;
  let requestId = 0;
  let filters = { search: '', status: '' };

  function setFilters(search: string, status: string) {
    if (filters.search === search && filters.status === status) return;
    filters = { search, status };
    invalidatePages();
  }

  // Imports and session deletion change the list, not the owner of running commands.
  function invalidatePages() {
    ++requestId;
    targets.value = [];
    cursors.value = [''];
    nextBeforeId.value = '';
    loaded.value = false;
  }

  function reset() {
    ++generation.value;
    invalidatePages();
    changing.value = false;
  }

  async function readPage(direction: PageDirection = 'current', size = limit) {
    const id = ++requestId;
    let path = size === limit ? pageCursors(cursors.value, direction, nextBeforeId.value) : [''];
    let triedPrevious = false;
    for (;;) {
      const result = await api.listTargets({ ...filters, beforeId: path.at(-1) ?? '', limit: size });
      if (id !== requestId) return;
      if (result.targets.length || path.length === 1) {
        limit = size;
        targets.value = reconcileRows(result.targets, targets.value, row => row.id);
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

  async function change<T extends Pick<Target, 'id' | 'status'>>(
    operation: () => Promise<T>, expectedId: string | undefined, apply: (result: T) => Target[],
  ) {
    if (changing.value) return;
    const version = generation.value;
    changing.value = true;
    try {
      const result = await operation();
      if (generation.value !== version) return;
      if (!result || (expectedId && result.id !== expectedId)) throw new Error(queueText.invalidResult);
      targets.value = apply(result);
      ++requestId;
      return result;
    } catch (error) {
      if (version === generation.value) throw error;
    } finally {
      if (version === generation.value) changing.value = false;
    }
  }

  return {
    targets, nextBeforeId, loaded, changing, pageNumber, generation, reset, invalidatePages, readPage, setFilters,
    remove: (request: DeleteTarget) => change(async () => checkedRemoval(await api.deleteTarget(request)), request.id, result => {
      return result.status === targetStatus.removed
        ? targets.value.filter(row => row.id !== result.id)
        : targets.value.map(row => row.id === result.id ? { ...row, status: result.status } : row);
    }),
    retry: (id: string) => change(() => api.retryTarget({ id }), id, result =>
      targets.value.map(row => row.id === result.id ? result : row)),
  };
});
