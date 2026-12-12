import type { Membership } from '../../api/types.ts';
import type { RemovalResult } from './stores/targetQueue.ts';
import type { Category } from './useSessionTargetQuery.ts';
import { storeToRefs } from 'pinia';
import { shallowRef, watch } from 'vue';
import { useMembershipDialog } from './useMembershipDialog.ts';
import { queueText } from '../../resources/targets.js';
import { membershipTabs } from '../../resources/navigation.ts';
import { useChatSelection } from '../capture/useChatSelection.ts';
import { useSessionTargetsStore } from './stores/sessionTargets.ts';
import { useSessionTargetPages } from './useSessionTargetPages.ts';
import { captureText } from '../../resources/capture.js';

export function useMembershipActions(account: () => string, onSynced: () => void) {
  const store = useSessionTargetsStore();
  const { page, selectedChat, snapshotUserId } = storeToRefs(store);
  const category = shallowRef<Category>(membershipTabs.joined.id);
  const { selecting, chosen, selection, full, toggle, configure, reconcile, reset, isCurrent } =
    useChatSelection(account, snapshotUserId, category);
  const { pageNumber, loading, error, search, filter, navigate, overviewVisible, refreshPage } =
    useSessionTargetPages(account, store, onSynced, { category, selection });
  const { rememberTrigger, focusCaptureAction, backToList } = useMembershipDialog(store);
  const actionNotice = shallowRef('');
  watch([category, search, filter, pageNumber, account], () => {
    actionNotice.value = '';
  });

  function refreshSelection(chats: Membership[]) {
    reconcile(chats);
    if (!selectedChat.value) return;
    if (chats[0]) selectedChat.value = chats[0];
    else store.closeDetails();
  }

  function toggleSelection() {
    actionNotice.value = '';
    if (selecting.value) reset();
    else selecting.value = true;
  }

  function openDetails(chat: Membership, button: EventTarget | null) {
    if (selecting.value) return toggle(chat);
    actionNotice.value = '';
    rememberTrigger(button);
    void store.openDetails(account(), chat);
  }

  async function closeCapture(count?: number) {
    selection.value = null;
    if (count) {
      reset();
      store.closeDetails();
      actionNotice.value = captureText.applied(count);
    }
    await focusCaptureAction();
  }

  async function afterRemoval(result: RemovalResult) {
    actionNotice.value = queueText[result.status];
    void refreshPage();
    await backToList({ removed: true });
    onSynced();
  }

  return {
    page, selectedChat, snapshotUserId, category, selecting, chosen, selection, full, configure, isCurrent,
    pageNumber, loading, error, search, filter, navigate, overviewVisible, refreshPage, backToList,
    actionNotice, refreshSelection, toggleSelection, openDetails, closeCapture, afterRemoval,
  };
}
