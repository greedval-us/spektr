import { computed, shallowRef } from 'vue';
import type { ConnectedSession, Session } from '../../../api/types.ts';
import { workspacePolling } from '../../../config/workspace.js';
import { reconcileRows } from '../../../shared/reconcileRows.ts';
import { deleteSessionText, sessionText } from '../../../resources/sessions.js';

export function useSessionDirectory() {
  const sessions = shallowRef<Session[]>([]);
  const ready = shallowRef(false);
  const checkedAt = shallowRef<number | null>(null);
  const acceptsJoins = computed(() => checkedAt.value !== null
    ? sessions.value.some(session => session.connected && session.acceptsJoins) : null);

  function apply(rows: Session[]) {
    sessions.value = reconcileRows(rows, sessions.value, row => row.accountName);
    checkedAt.value = performance.now();
    ready.value = true;
  }

  function invalidateParticipation() {
    checkedAt.value = null;
  }

  function hasRecentParticipation() {
    return checkedAt.value !== null && performance.now() - checkedAt.value < workspacePolling.participationIntervalMs;
  }

  function clear() {
    sessions.value = [];
    ready.value = false;
    invalidateParticipation();
  }

  function isConnected({ accountName, userId }: ConnectedSession) {
    return Boolean(userId) && sessions.value.some(row => row.connected && row.accountName === accountName && row.userId === userId);
  }

  function updateParticipation(accountName: string, userId: string, updated: Session) {
    if (updated?.accountName !== accountName || updated.userId !== userId) throw new Error(sessionText.changed);
    sessions.value = sessions.value.map(row => row.accountName === accountName ? { ...row, ...updated } : row);
  }

  function deletionRequest(accountName: string, expectedRevision?: string) {
    const session = sessions.value.find(row => row.accountName === accountName);
    if (!session) throw new Error(deleteSessionText.missing);
    if (session.connected) throw new Error(deleteSessionText.active);
    if (!session.revision) throw new Error(deleteSessionText.updateServer);
    if (session.revision !== expectedRevision) throw new Error(deleteSessionText.changed);
    return { accountName, expectedRevision };
  }

  function remove({ accountName, expectedRevision }: ReturnType<typeof deletionRequest>) {
    sessions.value = sessions.value.filter(row => row.accountName !== accountName || row.revision !== expectedRevision);
  }

  return { sessions, ready, acceptsJoins, apply, clear, isConnected, updateParticipation, deletionRequest, remove,
    invalidateParticipation, hasRecentParticipation };
}
