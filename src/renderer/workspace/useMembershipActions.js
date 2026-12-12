import { storeToRefs } from 'pinia';
import { shallowRef, watch } from 'vue';
import { useMembershipDialog } from './useMembershipDialog.js';
import { queueText } from '../resources/targets.js';
import { useChatSelection } from './useChatSelection.js';
import { useSessionTargetsStore } from '../stores/sessionTargets.js';
import { useSessionTargetPages } from './useSessionTargetPages.js';
import { captureText } from '../resources/capture.js';

export function useMembershipActions(account, onSynced) {
  const store = useSessionTargetsStore();
  const { page, selectedChat, snapshotUserId } = storeToRefs(store);
  const category = shallowRef('joined');
  const { selecting, chosen, selection, full, toggle, configure, reconcile, reset, isCurrent } =
    useChatSelection(account, snapshotUserId, category);
  const { pageNumber, loading, error, search, filter, navigate, overviewVisible, refreshPage } =
    useSessionTargetPages(account, store, onSynced, { category, selection });
  const { rememberTrigger, focusCaptureAction, backToList } = useMembershipDialog(store);
  const actionNotice = shallowRef('');
  watch([category, search, filter, pageNumber, account], () => {
    actionNotice.value = '';
  });

  function refreshSelection(chats) {
    reconcile(chats);
    if (!selectedChat.value) return;
    if (chats.length) selectedChat.value = chats[0];
    else store.closeDetails();
  }

  function toggleSelection() {
    actionNotice.value = '';
    if (selecting.value) reset();
    else selecting.value = true;
  }

  function openDetails(chat, button) {
    if (selecting.value) return toggle(chat);
    actionNotice.value = '';
    rememberTrigger(button);
    store.openDetails(account(), chat);
  }

  async function closeCapture(count) {
    selection.value = null;
    if (count) {
      reset();
      store.closeDetails();
      actionNotice.value = captureText.applied(count);
    }
    await focusCaptureAction();
  }

  async function afterRemoval(result) {
    actionNotice.value = queueText[result.status];
    refreshPage();
    await backToList({ removed: true });
    onSynced();
  }

  return {
    page, selectedChat, snapshotUserId, category, selecting, chosen, selection, full, configure, isCurrent,
    pageNumber, loading, error, search, filter, navigate, overviewVisible, refreshPage, backToList,
    actionNotice, refreshSelection, toggleSelection, openDetails, closeCapture, afterRemoval,
  };
}
