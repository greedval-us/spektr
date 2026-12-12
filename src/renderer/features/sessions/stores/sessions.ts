import type { ConnectedSession, Session } from '../../../api/types.ts';
import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { useSessionsApi } from '../../../api/desktop.ts';
import { connectedNotice, deleteSessionText, sessionText } from '../../../resources/sessions.js';
import { useTargetQueueStore } from '../../targets/stores/targetQueue.ts';
import { useSessionRequests } from './useSessionRequests.ts';
import { useSessionDirectory } from './useSessionDirectory.ts';

export const useSessionsStore = defineStore('sessions', () => {
  const api = useSessionsApi();
  const queue = useTargetQueueStore();
  const directory = useSessionDirectory();
  const { sessions, ready, acceptsJoins, isConnected } = directory;
  const { busy, error, request, reset: resetRequests } = useSessionRequests(ready, directory.invalidateParticipation);
  const outcome = shallowRef<ConnectedSession | string>('');
  const notice = computed(() => typeof outcome.value === 'string' ? outcome.value : connectedNotice(outcome.value.accountName));

  function reset() {
    resetRequests();
    directory.clear();
    clearNotice();
  }

  function clearNotice() { outcome.value = ''; }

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
      directory.apply(result.sessions);
      if (accountName) {
        if (connected?.accountName !== accountName) throw new Error(sessionText.changed);
        confirmConnection(connected);
      } else if (typeof outcome.value !== 'string' && !isConnected(outcome.value)) clearNotice();
    }, accountName ? 'write' : background ? 'poll' : 'read');
  }

  // The queue only needs participation for its pending-target hint. Reuse a
  // recent session list across automatic page refreshes and navigation.
  function refreshParticipation(force = false) {
    if (!force && directory.hasRecentParticipation()) return;
    return refresh(undefined, true);
  }

  // Capture the clicked identity before waiting for an active session poll.
  function setParticipation({ accountName, userId: expectedUserId }: Pick<Session, 'accountName' | 'userId'>, enabled: boolean) {
    clearNotice();
    return request(async current => {
      if (!expectedUserId || !isConnected({ accountName, userId: expectedUserId })) throw new Error(sessionText.changed);
      const updated = await api.setParticipation({ accountName, expectedUserId, enabled });
      if (!current()) return;
      directory.updateParticipation(accountName, expectedUserId, updated);
    });
  }

  function deleteSession(accountName: string, expectedRevision?: string) {
    return request(async current => {
      const input = directory.deletionRequest(accountName, expectedRevision);
      const result = await api.deleteSession(input);
      if (!current()) return;
      if (result?.accountName !== accountName) throw new Error(deleteSessionText.invalidResult);
      directory.remove(input);
      queue.invalidatePages();
      outcome.value = deleteSessionText.completed(result);
      return true;
    });
  }

  return { sessions, ready, busy, error, notice, acceptsJoins, reset, refresh, refreshParticipation,
    clearNotice, confirmConnection, setParticipation, deleteSession };
});
