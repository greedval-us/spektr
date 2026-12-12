import { useMatchesApi } from '../../../api/desktop.ts';
import { shallowRef } from 'vue';
import { TELEGRAM_LIMIT } from '../../../../shared/config/telegram.js';

export function useMatchViews(onAcknowledged: (batch: ReadonlySet<string>) => void) {
  const api = useMatchesApi();
  const unreadCount = shallowRef<string | null>(null);
  const queued = new Set<string>();
  let pending: Set<string> | undefined;
  let countRevision = 0;

  function clearQueued() {
    queued.clear();
  }

  function reset() {
    clearQueued();
    pending = undefined;
    ++countRevision;
    unreadCount.value = null;
  }

  async function readUnreadCount() {
    if (pending) return;
    const revision = ++countRevision;
    const result = await api.getMatchUnreadCount();
    if (revision === countRevision) unreadCount.value = result.count;
  }

  function takeBatch() {
    const batch = new Set<string>();
    for (const id of queued) {
      batch.add(id);
      queued.delete(id);
      if (batch.size === TELEGRAM_LIMIT.maxMatchViewIds) break;
    }
    return batch;
  }

  async function mark(ids: string[]) {
    for (const id of ids) {
      if (!pending?.has(id)) queued.add(id);
    }
    if (pending) return;
    while (queued.size) {
      ++countRevision;
      const batch = takeBatch();
      pending = batch;
      try {
        const result = await api.markMatchesViewed({ ids: [...batch] });
        // A reset can switch servers while the previous write is in flight.
        if (pending !== batch) return;
        unreadCount.value = result.count;
        onAcknowledged(batch);
      } catch {
        // The next feed poll retries visible rows after a transient error.
        if (pending === batch) clearQueued();
        return;
      } finally {
        if (pending === batch) pending = undefined;
      }
    }
  }

  return { unreadCount, readUnreadCount, mark, clearQueued, reset };
}
