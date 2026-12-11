import { computed, shallowRef, ref, toValue, watch } from 'vue';
import { captureLimits } from '../../shared/config/capture.js';

export function useChatSelection(accountName, snapshotUserId, category) {
  const selecting = ref(false);
  const chosen = shallowRef(new Set());
  const selection = shallowRef(null);
  const full = computed(() => chosen.value.size >= captureLimits.maxChats);

  function reset() {
    selecting.value = false;
    selection.value = null;
    chosen.value = new Set();
  }

  // Paging can clear the current rows, but only a change of identity invalidates the selection.
  watch([accountName, snapshotUserId, category], reset, { flush: 'sync' });

  function toggle(chat) {
    const next = new Set(chosen.value);
    if (next.has(chat.chatId)) next.delete(chat.chatId);
    else if (!full.value) next.add(chat.chatId);
    chosen.value = next;
  }

  function configure(chat) {
    const chatIds = chat ? [chat.chatId] : [...chosen.value];
    const userId = toValue(snapshotUserId);
    if (!userId || !chatIds.length) return;
    selection.value = { accountName: accountName(), userId, chatIds };
  }

  function reconcile(chats) {
    if (!selection.value || !chosen.value.size || chats.length === chosen.value.size) return;
    chosen.value = new Set(chats.map(chat => chat.chatId));
  }

  return { selecting, chosen, selection, full, toggle, configure, reconcile, reset,
    isCurrent: target => selection.value === target };
}
