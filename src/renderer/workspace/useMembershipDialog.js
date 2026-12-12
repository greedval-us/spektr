import { nextTick, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

export function useMembershipDialog(store) {
  const dialog = useTemplateRef('dialog');
  const closeButton = useTemplateRef('closeButton');
  let trigger;

  onMounted(() => dialog.value.showModal());
  onBeforeUnmount(() => dialog.value?.close());

  async function focusCaptureAction() {
    await nextTick();
    const action = dialog.value?.querySelector('[data-open-capture], [data-configure-selected]:enabled')
      ?? dialog.value?.querySelector('[data-select-chats]:enabled');
    (action ?? closeButton.value)?.focus();
  }

  async function backToList({ removed = false } = {}) {
    store.closeDetails();
    await nextTick();
    // After leaving a chat its original button can disappear on the next response.
    (!removed && trigger?.isConnected ? trigger : closeButton.value)?.focus();
  }

  return { rememberTrigger(button) { trigger = button; }, focusCaptureAction, backToList };
}
