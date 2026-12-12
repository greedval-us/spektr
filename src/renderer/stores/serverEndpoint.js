import { useServerApi } from '../api/desktop.ts';
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { connectionText } from '../resources/settings.js';
import { useConnectionStore } from './connection.js';

export const useServerEndpointStore = defineStore('server-endpoint', () => {
  const api = useServerApi();
  const connection = useConnectionStore();
  const health = shallowRef(null);
  const pending = ref('');
  const error = ref('');
  let currentRequest;

  async function run(operation, changesEndpoint) {
    try {
      health.value = await operation();
    } catch (cause) {
      error.value = cause?.message || connectionText.settingsFailed;
    } finally {
      if (changesEndpoint) await connection.refresh();
    }
  }

  function request(status, operation, changesEndpoint = false) {
    if (currentRequest) return currentRequest;
    pending.value = status;
    error.value = '';
    currentRequest = run(operation, changesEndpoint).finally(() => {
      pending.value = '';
      currentRequest = undefined;
    });
    return currentRequest;
  }

  const read = () => request(health.value ? 'checking' : 'loading', () => api.read());
  const connect = endpoint => request('checking', () => api.connect(endpoint), true);
  const disconnect = () => request('disconnecting', () => api.disconnect(), true);

  return { health, pending, error, read, connect, disconnect };
});
