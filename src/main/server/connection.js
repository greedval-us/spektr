import { once } from 'node:events';
import { get } from 'node:http';
import { isIP } from 'node:net';
import { isValidPort } from '../../shared/config/network.js';
import { HEALTH_RESPONSE_MAX_BYTES, REQUEST_TIMEOUT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { isLoopback } from './endpoint.js';

export class ServerEndpointError extends Error {}

function validateEndpoint(value) {
  const ip = typeof value?.ip === 'string' ? value.ip.trim() : '';
  if (!isIP(ip)) throw new ServerEndpointError(connectionMessages.invalidIp);
  const port = value.port;
  if (!isValidPort(port)) throw new ServerEndpointError(connectionMessages.invalidPort);
  return { ip, port };
}

async function checkHealth({ ip, port }) {
  try {
    const request = get({
      hostname: ip, port, path: '/health', headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT.healthMs),
    });
    const [response] = await once(request, 'response');
    try {
      if (response.statusCode !== 200 && response.statusCode !== 503) return 'invalid_response';
      const chunks = [];
      let size = 0;
      for await (const chunk of response) {
        size += chunk.length;
        if (size > HEALTH_RESPONSE_MAX_BYTES) return 'invalid_response';
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (response.statusCode === 200 && body?.status === 'ok') return 'connected';
      if (response.statusCode === 503 && body?.status === 'database_unavailable') return 'database_unavailable';
      return 'invalid_response';
    } finally {
      response.destroy();
    }
  } catch (error) {
    return error instanceof SyntaxError ? 'invalid_response' : 'unreachable';
  }
}

export function createServerConnection(store, onEndpointChange = () => {}) {
  const disconnected = { endpoint: null, status: 'disconnected' };

  async function check(endpoint) {
    return { endpoint, status: await checkHealth(endpoint) };
  }

  return {
    async read() {
      const saved = store.readServerEndpoint();
      return saved === null ? disconnected : check(validateEndpoint(saved));
    },
    async connect(value) {
      const endpoint = validateEndpoint(value);
      let transport;
      if (value.grpcPort !== undefined || value.tls !== undefined) {
        const { port } = validateEndpoint({ ip: endpoint.ip, port: value.grpcPort });
        if (typeof value.tls !== 'boolean' || (!value.tls && !isLoopback(endpoint.ip))) {
          throw new ServerEndpointError(connectionMessages.tlsRequired);
        }
        transport = { port, tls: value.tls };
      }
      store.saveServerEndpoint(endpoint, transport);
      onEndpointChange();
      return check(endpoint);
    },
    disconnect() {
      store.saveServerEndpoint(null);
      onEndpointChange();
      return disconnected;
    },
  };
}
