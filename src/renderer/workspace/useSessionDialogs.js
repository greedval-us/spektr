import { nextTick, shallowRef, watch } from 'vue';

export function useSessionDialogs(sessions, fallbackButton) {
  const dialog = shallowRef(null);

  function openDialog(kind, { accountName, userId, revision }, trigger) {
    dialog.value = { kind, accountName, userId, revision, trigger };
  }

  async function closeDialog() {
    if (!dialog.value) return;
    const { trigger } = dialog.value;
    dialog.value = null;
    await nextTick();
    if (!dialog.value) (trigger?.isConnected ? trigger : fallbackButton.value)?.focus();
  }

  watch(sessions, rows => {
    if (!dialog.value) return;
    const { kind, accountName, userId, revision } = dialog.value;
    const current = rows.find(session => session.accountName === accountName);
    if (!current || current.userId !== userId || current.revision !== revision ||
        (kind === 'delete' && current.connected) || (kind === 'cleanup' && !current.connected)) closeDialog();
  });

  return { dialog, openDialog, closeDialog };
}
