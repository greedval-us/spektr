import { nextTick, shallowRef, watch } from 'vue';

export function useSessionDialogs(sessions, fallbackButton) {
  const dialog = shallowRef(null);

  function openDialog(kind, { accountName, userId }, trigger) {
    dialog.value = { kind, accountName, userId, trigger };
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
    const { kind, accountName, userId } = dialog.value;
    const current = rows.find(session => session.accountName === accountName);
    // The delete dialog has its own missing-session message and confirmation lifecycle.
    if (!current && kind === 'delete') return;
    if (!current || current.userId !== userId || (kind === 'cleanup' && !current.connected)) closeDialog();
  });

  return { dialog, openDialog, closeDialog };
}
