import type { Membership, Selection } from '../../api/types.ts';
import type { WatchSource } from 'vue';
import { computed, shallowRef, ref, toValue, watch } from 'vue';
import { captureLimits } from '../../../shared/config/capture.js';

export function useChatSelection(accountName: () => string, snapshotUserId: WatchSource<string | undefined>, category: WatchSource<string>) {
  const selecting = ref(false);
  const chosen = shallowRef(new Set<string>());
  const selection = shallowRef<Selection | null>(null);
  const full = computed(() => chosen.value.size >= captureLimits.maxChats);

  function reset() {
    selecting.value = false;
    selection.value = null;
    chosen.value = new Set();
  }

  // Paging can clear the current rows, but only a change of identity invalidates the selection.
  watch([accountName, snapshotUserId, category], reset, { flush: 'sync' });

  function toggle(chat: Membership) {
    const next = new Set(chosen.value);
    if (next.has(chat.chatId)) next.delete(chat.chatId);
    else if (!full.value) next.add(chat.chatId);
    chosen.value = next;
  }

  function configure(chat?: Membership) {
    const chatIds = chat ? [chat.chatId] : [...chosen.value];
    const userId = toValue<string | undefined>(snapshotUserId);
    if (!userId || !chatIds.length) return;
    selection.value = { accountName: accountName(), userId, chatIds };
  }

  function reconcile(chats: Membership[]) {
    if (!selection.value || !chosen.value.size || chats.length === chosen.value.size) return;
    chosen.value = new Set(chats.map(chat => chat.chatId));
  }

  return { selecting, chosen, selection, full, toggle, configure, reconcile, reset,
    isCurrent: (target: Selection) => selection.value === target };
}
