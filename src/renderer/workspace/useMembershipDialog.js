import { nextTick, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

export function useMembershipDialog(store) {
  const dialog = useTemplateRef('dialog');
  const closeButton = useTemplateRef('closeButton');
  let trigger;

  onMounted(() => dialog.value.showModal());
  onBeforeUnmount(() => dialog.value?.close());

  async function focusCaptureAction() {
    await nextTick();
    const action = dialog.value?.querySelector('[data-open-capture], [data-configure-selected], [data-select-chats]');
    (action ?? closeButton.value)?.focus();
  }

  async function backToList() {
    store.closeDetails();
    await nextTick();
    (trigger?.isConnected ? trigger : closeButton.value)?.focus();
  }

  return { rememberTrigger(button) { trigger = button; }, focusCaptureAction, backToList };
}
