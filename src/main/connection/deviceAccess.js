import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { isValidTls } from '../../shared/config/network.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { createGrpcClient } from './grpcClient.js';

const proto = fileURLToPath(new URL('../../../proto/spektr/v1/client_access.proto', import.meta.url));
/** @type {import('../../../.cache/grpc/client_access.js').ProtoGrpcType['spektr']['v1']['ClientAccess'] | undefined} */
let service;

/** @param {import('./ports.ts').ServerTarget} target @param {string} proof @param {AbortSignal} signal */
export async function requestDeviceAccess({ ip, port, tls }, proof, signal) {
  if (!isIP(ip) || !isValidTls(ip, tls)) throw new Error(connectionMessages.tlsRequired);
  service ??= /** @type {grpc.GrpcObject & import('../../../.cache/grpc/client_access.js').ProtoGrpcType} */ (grpc.loadPackageDefinition(loader.loadSync(proto, { defaults: true }))).spektr.v1.ClientAccess;
  const client = createGrpcClient(service, { ip, port, tls });
  /** @type {grpc.ClientUnaryCall | undefined} */
  let call;
  const abort = () => call?.cancel();
  try {
    signal.throwIfAborted();
    /** @type {Promise<import('../../../.cache/grpc/spektr/v1/RequestAccessReply.js').RequestAccessReply__Output>} */
    const pending = new Promise((resolve, reject) => {
      call = client.requestAccess({ proof }, { deadline: Date.now() + REQUEST_TIMEOUT.enrollmentMs },
        (error, reply) => error || !reply ? reject(error ?? new Error('Missing access reply')) : resolve(reply));
      signal.addEventListener('abort', abort, { once: true });
    });
    return await pending;
  } finally {
    signal.removeEventListener('abort', abort);
    client.close();
  }
}
