import type { Ref } from 'vue';
import type { Session } from '../../api/types.ts';
import { nextTick, shallowRef, watch } from 'vue';

type Kind = 'cleanup' | 'delete' | 'groups' | 'journal';
type Identity = Pick<Session, 'accountName' | 'userId' | 'revision'>;
type Dialog = Identity & { kind: Kind; trigger: HTMLElement | null };

export function useSessionDialogs(sessions: Readonly<Ref<Session[]>>, fallbackButton: Readonly<Ref<HTMLElement | null>>) {
  const dialog = shallowRef<Dialog | null>(null);

  function openDialog(kind: Kind, { accountName, userId, revision }: Identity, trigger: HTMLElement | null) {
    dialog.value = { kind, accountName, userId, ...(revision !== undefined && { revision }), trigger };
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
