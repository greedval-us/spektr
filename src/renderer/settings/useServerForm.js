// @ts-check
import { computed, ref, watch } from 'vue';
import { DEFAULT_GRPC_PORT, DEFAULT_HEALTH_PORT, DEFAULT_SERVER_IP, requiresTls } from '../../shared/config/network.js';
import { sameServerAddress, serverAddress } from '../../shared/serverAddress.js';
import { useConnectionStore } from '../stores/connection.ts';
import { useServerEndpointStore } from '../stores/serverEndpoint.ts';

export function useServerForm() {
  const connection = useConnectionStore();
  const server = useServerEndpointStore();
  const ip = ref(server.health?.endpoint?.ip ?? DEFAULT_SERVER_IP);
  const port = ref(server.health?.endpoint?.port ?? DEFAULT_HEALTH_PORT);
  const selected = computed(() => {
    const access = connection.access;
    return access?.ip === ip.value && access.healthPort === port.value ? serverAddress(access) : null;
  });
  const grpcPort = ref(selected.value?.grpcPort ?? DEFAULT_GRPC_PORT);
  const tls = ref(selected.value?.tls ?? requiresTls(ip.value));

  watch(ip, host => {
    tls.value = selected.value?.tls ?? requiresTls(host);
  }, { flush: 'sync' });
  watch([() => connection.access?.ip, () => connection.access?.healthPort,
    () => connection.access?.port, () => connection.access?.tls], () => {
    if (selected.value) {
      grpcPort.value = selected.value.grpcPort ?? DEFAULT_GRPC_PORT;
      tls.value = selected.value.tls ?? requiresTls(ip.value);
    }
  });
  watch(() => server.health, health => {
    ip.value = health?.endpoint?.ip ?? DEFAULT_SERVER_IP;
    port.value = health?.endpoint?.port ?? DEFAULT_HEALTH_PORT;
    grpcPort.value = selected.value?.grpcPort ?? DEFAULT_GRPC_PORT;
    tls.value = selected.value?.tls ?? requiresTls(ip.value);
  });

  const sameEndpoint = computed(() =>
    server.health?.endpoint?.ip === ip.value && server.health.endpoint.port === port.value &&
    selected.value !== null && sameServerAddress(selected.value, {
      ip: ip.value, httpPort: port.value, grpcPort: grpcPort.value, tls: tls.value,
    }));
  const status = computed(() => {
    if (server.pending) return server.pending;
    if (server.health?.endpoint && !sameEndpoint.value) return 'modified';
    return server.health?.status ?? 'unknown';
  });

  function submit() {
    if (sameEndpoint.value) return server.read();
    return server.connect({ ip: ip.value, port: port.value, grpcPort: grpcPort.value, tls: tls.value });
  }

  watch(() => connection.access?.configured, connected => {
    if (connected && sameEndpoint.value && ['unreachable', 'database_unavailable'].includes(server.health?.status ?? '')) {
      return server.read();
    }
  });

  return { ip, port, grpcPort, tls, sameEndpoint, status, submit };
}
