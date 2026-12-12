import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { workspacePolling } from '../config/workspace.js';
import { useSessionsApi } from '../api/desktop.ts';
import { connectedNotice, deleteSessionText } from '../resources/sessions.js';
import { useTargetQueueStore } from './targetQueue.js';
import { useSessionRequests } from './useSessionRequests.js';

export const useSessionsStore = defineStore('sessions', () => {
  const api = useSessionsApi();
  const queue = useTargetQueueStore();
  const sessions = shallowRef([]);
  let participationCheckedAt = -Infinity;
  const ready = shallowRef(false);
  const { busy, error, request, reset: resetRequests } = useSessionRequests(ready);
  const notice = shallowRef('');
  const acceptsJoins = computed(() => ready.value && !error.value
    ? sessions.value.some(session => session.connected && session.acceptsJoins) : null);

  function reset() {
    resetRequests();
    participationCheckedAt = -Infinity;
    sessions.value = [];
    ready.value = false;
    notice.value = '';
  }

  function refresh(accountName, background = false) {
    return request(async current => {
      if (accountName) {
        await api.connectSession({ accountName });
        if (!current()) return;
        notice.value = connectedNotice(accountName);
      }
      const result = await api.listSessions();
      if (!current()) return;
      sessions.value = result.sessions;
      participationCheckedAt = performance.now();
      ready.value = true;
    }, accountName ? 'write' : background ? 'poll' : 'read');
  }

  // The queue only needs participation for its pending-target hint. Reuse a
  // recent session list across automatic page refreshes and navigation.
  function refreshParticipation(force = false) {
    if (!force && ready.value && !error.value &&
        performance.now() - participationCheckedAt < workspacePolling.participationIntervalMs) return;
    return refresh(undefined, true);
  }

  function setParticipation(accountName, enabled) {
    notice.value = '';
    return request(async current => {
      const updated = await api.setParticipation({ accountName, enabled });
      if (!current()) return;
      sessions.value = sessions.value.map(session => session.accountName === accountName ? updated : session);
    });
  }

  function deleteSession(accountName, expectedRevision) {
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
      notice.value = deleteSessionText.completed(result);
      return true;
    });
  }

  return { sessions, ready, busy, error, notice, acceptsJoins, reset, refresh, refreshParticipation, setParticipation, deleteSession };
});
