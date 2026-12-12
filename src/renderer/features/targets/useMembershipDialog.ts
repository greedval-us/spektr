import { nextTick, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

export function useMembershipDialog(store: { closeDetails(): void }) {
  const dialog = useTemplateRef<HTMLDialogElement>('dialog');
  const closeButton = useTemplateRef<HTMLButtonElement>('closeButton');
  let trigger: HTMLElement | undefined;

  onMounted(() => dialog.value?.showModal());
  onBeforeUnmount(() => dialog.value?.close());

  async function focusCaptureAction() {
    await nextTick();
    const action = dialog.value?.querySelector<HTMLElement>('[data-open-capture], [data-configure-selected]:enabled')
      ?? dialog.value?.querySelector<HTMLElement>('[data-select-chats]:enabled');
    (action ?? closeButton.value)?.focus();
  }

  async function backToList({ removed = false } = {}) {
    store.closeDetails();
    await nextTick();
    // After leaving a chat its original button can disappear on the next response.
    (!removed && trigger?.isConnected ? trigger : closeButton.value)?.focus();
  }

  return { rememberTrigger(button: EventTarget | null) { trigger = button instanceof HTMLElement ? button : undefined; }, focusCaptureAction, backToList };
}
