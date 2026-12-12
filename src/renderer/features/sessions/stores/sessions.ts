import type { ConnectedSession, Session } from '../../../api/types.ts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { workspacePolling } from '../../../config/workspace.js';
import { reconcileRows } from '../../../shared/reconcileRows.ts';
import { useSessionsApi } from '../../../api/desktop.ts';
import { connectedNotice, deleteSessionText, sessionText } from '../../../resources/sessions.js';
import { useTargetQueueStore } from '../../targets/stores/targetQueue.ts';
import { useSessionRequests } from './useSessionRequests.ts';

export const useSessionsStore = defineStore('sessions', () => {
  const api = useSessionsApi();
  const queue = useTargetQueueStore();
  const sessions = shallowRef<Session[]>([]);
  const participationCheckedAt = shallowRef<number | null>(null);
  const ready = shallowRef(false);
  const { busy, error, request, reset: resetRequests } = useSessionRequests(ready, () => {
    participationCheckedAt.value = null;
  });
  const outcome = shallowRef<ConnectedSession | string>('');
  const notice = computed(() => typeof outcome.value === 'string' ? outcome.value : connectedNotice(outcome.value.accountName));
  const acceptsJoins = computed(() => participationCheckedAt.value !== null
    ? sessions.value.some(session => session.connected && session.acceptsJoins) : null);

  function reset() {
    resetRequests();
    participationCheckedAt.value = null;
    sessions.value = [];
    ready.value = false;
    clearNotice();
  }

  function clearNotice() { outcome.value = ''; }

  function isConnected({ accountName, userId }: ConnectedSession) {
    return Boolean(userId) && sessions.value.some(row => row.connected && row.accountName === accountName && row.userId === userId);
  }

  function confirmConnection(identity: ConnectedSession) {
    if (!isConnected(identity)) {
      clearNotice();
      error.value = sessionText.changed;
      return;
    }
    outcome.value = identity;
  }

  function refresh(accountName?: string, background = false) {
    return request(async current => {
      if (accountName) clearNotice();
      const connected = accountName ? await api.connectSession({ accountName }) : null;
      if (!current()) return;
      const result = await api.listSessions();
      if (!current()) return;
      sessions.value = reconcileRows(result.sessions, sessions.value, row => row.accountName);
      participationCheckedAt.value = performance.now();
      ready.value = true;
      if (accountName) {
        if (connected?.accountName !== accountName) throw new Error(sessionText.changed);
        confirmConnection(connected);
      } else if (typeof outcome.value !== 'string' && !isConnected(outcome.value)) clearNotice();
    }, accountName ? 'write' : background ? 'poll' : 'read');
  }

  // The queue only needs participation for its pending-target hint. Reuse a
  // recent session list across automatic page refreshes and navigation.
  function refreshParticipation(force = false) {
    if (!force && participationCheckedAt.value !== null &&
        performance.now() - participationCheckedAt.value < workspacePolling.participationIntervalMs) return;
    return refresh(undefined, true);
  }

  // Capture the clicked identity before waiting for an active session poll.
  function setParticipation({ accountName, userId: expectedUserId }: Pick<Session, 'accountName' | 'userId'>, enabled: boolean) {
    clearNotice();
    return request(async current => {
      const selected = sessions.value.find(row => row.accountName === accountName);
      if (!expectedUserId || !selected?.connected || selected.userId !== expectedUserId) throw new Error(sessionText.changed);
      const updated = await api.setParticipation({ accountName, expectedUserId, enabled });
      if (!current()) return;
      if (updated?.accountName !== accountName || updated.userId !== expectedUserId) throw new Error(sessionText.changed);
      sessions.value = sessions.value.map(session => session.accountName === accountName ? updated : session);
    });
  }

  function deleteSession(accountName: string, expectedRevision?: string) {
    return request(async current => {
      const session = sessions.value.find(row => row.accountName === accountName);
      if (!session) throw new Error(deleteSessionText.missing);
      if (session.connected) throw new Error(deleteSessionText.active);
      if (!session.revision) throw new Error(deleteSessionText.updateServer);
      if (session.revision !== expectedRevision) throw new Error(deleteSessionText.changed);
      const result = await api.deleteSession({ accountName, expectedRevision });
      if (!current()) return;
      if (result?.accountName !== accountName) throw new Error(deleteSessionText.invalidResult);
      sessions.value = sessions.value.filter(row => row.accountName !== accountName || row.revision !== expectedRevision);
      queue.reset();
      outcome.value = deleteSessionText.completed(result);
      return true;
    });
  }

  return { sessions, ready, busy, error, notice, acceptsJoins, reset, refresh, refreshParticipation,
    clearNotice, confirmConnection, setParticipation, deleteSession };
});
