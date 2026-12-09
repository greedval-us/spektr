import { computed, onMounted, ref, watch } from 'vue';
import { DEFAULT_GRPC_PORT, DEFAULT_HEALTH_PORT, DEFAULT_SERVER_IP, isLoopbackAddress } from '../../shared/config/network.js';
import { useConnectionStore } from '../stores/connection.js';
import { useServerEndpointStore } from '../stores/serverEndpoint.js';

export function useServerForm() {
  const connection = useConnectionStore();
  const server = useServerEndpointStore();
  const ip = ref(server.health?.endpoint?.ip ?? DEFAULT_SERVER_IP);
  const port = ref(server.health?.endpoint?.port ?? DEFAULT_HEALTH_PORT);
  const grpcPort = ref(connection.access?.port ?? DEFAULT_GRPC_PORT);
  const tls = ref(connection.access?.ip === ip.value ? connection.access.tls : !isLoopbackAddress(ip.value));

  watch(ip, host => {
    tls.value = connection.access?.ip === host ? connection.access.tls : !isLoopbackAddress(host);
  }, { flush: 'sync' });
  watch([() => connection.access?.ip, () => connection.access?.port, () => connection.access?.tls], ([host, rpcPort, secure]) => {
    if (host && host === ip.value) {
      grpcPort.value = rpcPort;
      tls.value = secure;
    }
  });
  watch(() => server.health, health => {
    ip.value = health.endpoint?.ip ?? DEFAULT_SERVER_IP;
    port.value = health.endpoint?.port ?? DEFAULT_HEALTH_PORT;
    if (!health.endpoint) {
      grpcPort.value = DEFAULT_GRPC_PORT;
      tls.value = false;
    } else if (connection.access?.ip === ip.value) {
      grpcPort.value = connection.access.port;
      tls.value = connection.access.tls;
    }
  });

  const sameEndpoint = computed(() =>
    server.health?.endpoint?.ip === ip.value && server.health.endpoint.port === port.value &&
    connection.access?.port === grpcPort.value && connection.access?.tls === tls.value);
  const status = computed(() => {
    if (server.pending) return server.pending;
    if (server.health?.endpoint && !sameEndpoint.value) return 'modified';
    return server.health?.status ?? 'unknown';
  });

  function submit() {
    if (sameEndpoint.value) return server.read();
    return server.connect({ ip: ip.value, port: port.value, grpcPort: grpcPort.value, tls: tls.value });
  }

  onMounted(server.read);
  watch(() => connection.access?.configured, connected => {
    if (connected && sameEndpoint.value && ['unreachable', 'database_unavailable'].includes(server.health?.status)) {
      server.read();
    }
  });

  return { ip, port, grpcPort, tls, sameEndpoint, status, submit };
}
