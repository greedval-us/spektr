import type { Health, Disconnected, ServerApi } from '../api/types.ts';
import { useServerApi } from '../api/desktop.ts';
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { connectionText } from '../resources/settings.js';
import { useConnectionStore } from './connection.ts';

type OperationStatus = 'checking' | 'loading' | 'disconnecting';

export const useServerEndpointStore = defineStore('server-endpoint', () => {
  const api = useServerApi();
  const connection = useConnectionStore();
  const health = shallowRef<Health | Disconnected | null>(null);
  const pending = ref<OperationStatus | ''>('');
  const error = ref('');
  let currentRequest: Promise<void> | undefined;

  async function run(operation: ServerApi['read'], changesEndpoint: boolean) {
    try {
      health.value = await operation();
    } catch (cause) {
      error.value = cause instanceof Error && cause.message || connectionText.settingsFailed;
    } finally {
      if (changesEndpoint) await connection.refresh();
    }
  }

  function request(status: OperationStatus, operation: ServerApi['read'], changesEndpoint = false) {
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
  const connect = (endpoint: Parameters<ServerApi['connect']>[0]) => request('checking', () => api.connect(endpoint), true);
  const disconnect = () => request('disconnecting', () => api.disconnect(), true);

  return { health, pending, error, read, connect, disconnect };
});
