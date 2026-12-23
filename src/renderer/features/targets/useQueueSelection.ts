import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import type { Target } from '../../api/types.ts';
import { canRequestRemoval, canRetryJoin, targetStatus } from '../../../shared/contracts/targets.js';
import { useTargetQueueStore } from './stores/targetQueue.ts';
import { queueText as text } from '../../resources/targets.js';

export function useQueueSelection() {
  const queue = useTargetQueueStore();
  const chosen = shallowRef(new Map<string, Target>());
  const page = computed(() => queue.targets.filter(row => canRequestRemoval(row.status)));
  const all = computed(() => !!page.value.length && page.value.every(row => chosen.value.has(row.id)));
  const some = computed(() => page.value.some(row => chosen.value.has(row.id)));
  const retryable = computed(() => [...chosen.value.values()].filter(row => canRetryJoin(row.status)));
  const confirming = ref(false);
  const running = ref(false);
  const progress = ref('');
  let version = 0;
  let anchor: string | undefined;

  function selectRow(row: Target, range: boolean) {
    const rows = page.value;
    const start = range ? rows.findIndex(item => item.id === anchor) : -1;
    const end = rows.findIndex(item => item.id === row.id);
    if (end < 0 || running.value || queue.changing) return;
    const selected = start < 0 ? [row] : rows.slice(Math.min(start, end), Math.max(start, end) + 1);
    const origin = start < 0 ? row.id : anchor;
    toggle(selected, !chosen.value.has(row.id));
    anchor = origin;
  }

  function clear() {
    version++;
    anchor = undefined;
    chosen.value = new Map();
    confirming.value = running.value = false;
    progress.value = '';
  }

  function toggle(rows: Target[], select: boolean) {
    anchor = undefined;
    const next = new Map(chosen.value);
    for (const row of rows) {
      if (select && canRequestRemoval(row.status)) next.set(row.id, row);
      else next.delete(row.id);
    }
    chosen.value = next;
  }

  // Never transfer a selection to a different account or chat after polling.
  watch(() => queue.targets, (rows, previous) => {
    if (anchor && (rows.length !== previous.length || rows.some((row, i) => {
      const old = previous[i];
      return !old || old.id !== row.id || old.accountName !== row.accountName || old.chatId !== row.chatId;
    }))) anchor = undefined;
    if (running.value || confirming.value || !chosen.value.size) return;
    const next = new Map(chosen.value);
    for (const row of rows) {
      const old = next.get(row.id);
      if (!old) continue;
      if (old.accountName !== row.accountName || old.chatId !== row.chatId || !canRequestRemoval(row.status)) next.delete(row.id);
      else next.set(row.id, row);
    }
    chosen.value = next;
  });
  watch(() => queue.generation, clear, { flush: 'sync' });
  onScopeDispose(clear);

  async function run(action: 'retry' | 'remove') {
    if (running.value || queue.changing || (action === 'remove' && !confirming.value)) return;
    const rows = action === 'retry' ? retryable.value : [...chosen.value.values()];
    const current = version;
    confirming.value = false;
    running.value = true;
    const done: Target[] = [];
    let failure = '';
    try {
      for (const [index, row] of rows.entries()) {
        if (current !== version) return;
        progress.value = text.progress + ' ' + index + ' / ' + rows.length;
        try {
          const result = action === 'retry' ? await queue.retry(row.id) : await queue.remove({
            id: row.id, expectedAccountName: row.accountName || '', expectedChatId: row.chatId || '',
          });
          if (!result || result.status === targetStatus.removeFailed) throw new Error(text.invalidResult);
          done.push(row);
        } catch (cause) {
          failure ||= cause instanceof Error ? cause.message : text.invalidResult;
        }
      }
      if (current !== version) return;
      toggle(done, false);
      const summary = text.accepted + ' — ' + done.length + '.';
      return failure ? summary + ' ' + text.failed + ' — ' + (rows.length - done.length) + '. ' + failure : summary;
    } finally {
      if (current === version) {
        running.value = false;
        progress.value = '';
      }
    }
  }

  return { chosen, page, all, some, retryable, confirming, running, progress, clear, toggle, selectRow, run };
}
