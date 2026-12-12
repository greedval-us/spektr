import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { connectedNotice, deleteSessionText } from '../resources/sessions.js';
import { useTargetQueueStore } from './targetQueue.js';
import { useSessionRequests } from './useSessionRequests.js';

export const useSessionsStore = defineStore('sessions', () => {
  const queue = useTargetQueueStore();
  const sessions = shallowRef([]);
  const ready = ref(false);
  const { busy, error, request, reset: resetRequests } = useSessionRequests(ready);
  const notice = ref('');
  const acceptsJoins = computed(() => ready.value && !error.value
    ? sessions.value.some(session => session.connected && session.acceptsJoins) : null);

  function reset() {
    resetRequests();
    sessions.value = [];
    ready.value = false;
    notice.value = '';
  }

  function refresh(accountName, background = false) {
    return request(async current => {
      if (accountName) {
        await window.spektrTelegram.connectSession({ accountName });
        if (!current()) return;
        notice.value = connectedNotice(accountName);
      }
      const result = await window.spektrTelegram.listSessions();
      if (!current()) return;
      sessions.value = result.sessions;
      ready.value = true;
    }, accountName ? 'write' : background ? 'poll' : 'read');
  }

  function setParticipation(accountName, enabled) {
    notice.value = '';
    return request(async current => {
      const updated = await window.spektrTelegram.setParticipation({ accountName, enabled });
      if (!current()) return;
      sessions.value = sessions.value.map(session => session.accountName === accountName ? updated : session);
    });
  }

  function deleteSession(accountName) {
    return request(async current => {
      const session = sessions.value.find(row => row.accountName === accountName);
      if (!session) throw new Error(deleteSessionText.missing);
      if (session.connected) throw new Error(deleteSessionText.active);
      const result = await window.spektrTelegram.deleteSession({ accountName });
      if (!current()) return;
      if (result?.accountName !== accountName) throw new Error(deleteSessionText.invalidResult);
      sessions.value = sessions.value.filter(row => row.accountName !== accountName);
      queue.reset();
      notice.value = deleteSessionText.completed(result);
      return true;
    });
  }

  return { sessions, ready, busy, error, notice, acceptsJoins, reset, refresh, setParticipation, deleteSession };
});
