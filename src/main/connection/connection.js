import { once } from 'node:events';
import { get } from 'node:http';
import { isIP } from 'node:net';
import { isValidPort, isValidTls } from '../../shared/config/network.js';
import { HEALTH_RESPONSE_MAX_BYTES, REQUEST_TIMEOUT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { healthEndpoint } from '../../shared/contracts/transport.js';

export class ServerEndpointError extends Error {}

/** @param {Partial<import('../../shared/connection.ts').Endpoint>} value */
function validateEndpoint(value) {
  const ip = typeof value?.ip === 'string' ? value.ip.trim() : '';
  if (!isIP(ip)) throw new ServerEndpointError(connectionMessages.invalidIp);
  const port = value.port;
  if (!isValidPort(port)) throw new ServerEndpointError(connectionMessages.invalidPort);
  return { ip, port };
}

/** @param {import('../../shared/connection.ts').Endpoint} endpoint @returns {Promise<import('../../shared/desktop.ts').Health['status']>} */
async function checkHealth({ ip, port }) {
  try {
    const request = get({
      hostname: ip, port, path: healthEndpoint.path, headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT.healthMs),
    });
    const [response] = await once(request, 'response');
    try {
      const { ok, unavailable } = healthEndpoint;
      if (response.statusCode !== ok.code && response.statusCode !== unavailable.code) return 'invalid_response';
      const chunks = [];
      let size = 0;
      for await (const chunk of response) {
        size += chunk.length;
        if (size > HEALTH_RESPONSE_MAX_BYTES) return 'invalid_response';
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (response.statusCode === ok.code && body?.status === ok.status) return 'connected';
      if (response.statusCode === unavailable.code && body?.status === unavailable.status) return unavailable.status;
      return 'invalid_response';
    } finally {
      response.destroy();
    }
  } catch (error) {
    return error instanceof SyntaxError ? 'invalid_response' : 'unreachable';
  }
}

/** @param {Pick<ReturnType<typeof import('../settings/serverProfile.js').createServerProfile>, 'readServerEndpoint' | 'saveServerEndpoint'>} store @param {() => void} [onEndpointChange] */
export function createServerConnection(store, onEndpointChange = () => {}) {
  /** @type {import('../../shared/desktop.ts').Disconnected} */
  const disconnected = { endpoint: null, status: 'disconnected' };

  /** @param {import('../../shared/connection.ts').Endpoint} endpoint */
  async function check(endpoint) {
    return { endpoint, status: await checkHealth(endpoint) };
  }

  return {
    async read() {
      const saved = store.readServerEndpoint();
      return saved === null ? disconnected : check(validateEndpoint(saved));
    },
    /** @param {Parameters<import('../../shared/desktop.ts').ServerApi['connect']>[0]} value */
    async connect(value) {
      const endpoint = validateEndpoint(value);
      let transport;
      if (value.grpcPort !== undefined || value.tls !== undefined) {
        if (!isValidPort(value.grpcPort)) throw new ServerEndpointError(connectionMessages.invalidPort);
        const { port } = validateEndpoint({ ip: endpoint.ip, port: value.grpcPort });
        if (typeof value.tls !== 'boolean' || !isValidTls(endpoint.ip, value.tls)) {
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
