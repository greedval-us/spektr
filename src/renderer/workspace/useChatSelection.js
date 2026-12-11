import { computed, shallowRef, ref, watch } from 'vue';
import { captureLimits } from '../../shared/config/capture.js';

export function useChatSelection(accountName, page, category) {
  const selecting = ref(false);
  const chosen = shallowRef(new Map());
  const selection = shallowRef(null);
  const full = computed(() => chosen.value.size >= captureLimits.maxChats);
  let identity;

  function reset() {
    selecting.value = false;
    selection.value = null;
    chosen.value = new Map();
  }

  watch([accountName, category], reset);
  watch(page, current => {
    if (!current) return; // Paging temporarily clears the list.
    if (identity !== current.snapshotUserId) reset();
    identity = current.snapshotUserId;
    if (chosen.value.size && current.memberships) {
      const next = new Map(chosen.value);
      for (const chat of current.memberships) {
        if (next.has(chat.chatId)) next.set(chat.chatId, chat);
      }
      chosen.value = next;
    }
  }, { immediate: true });

  function toggle(chat) {
    const next = new Map(chosen.value);
    if (next.has(chat.chatId)) next.delete(chat.chatId);
    else if (!full.value) next.set(chat.chatId, chat);
    chosen.value = next;
  }

  function configure(chat) {
    const chats = chat ? [chat] : [...chosen.value.values()];
    if (!identity || !chats.length) return;
    selection.value = { accountName: accountName(), userId: identity, chats };
  }

  return { selecting, chosen, selection, full, toggle, configure, reset };
}
