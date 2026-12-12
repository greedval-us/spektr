import { isIP } from 'node:net';
import grpc from '@grpc/grpc-js';
import { MAX_GRPC_REQUEST_BYTES, MAX_GRPC_RESPONSE_BYTES } from '../config/transport.js';

/** @param {unknown} code */
export function credentialsRejected(code) {
  return code === grpc.status.UNAUTHENTICATED || code === grpc.status.PERMISSION_DENIED;
}

/** @template {grpc.Client} T @param {new (address: string, credentials: grpc.ChannelCredentials, options: grpc.ClientOptions) => T} Service @param {{ip: string, port: number, tls: boolean}} target */
export function createGrpcClient(Service, { ip, port, tls }) {
  const host = isIP(ip) === 6 ? `[${ip}]` : ip;
  const credentials = tls
    ? grpc.credentials.createSsl(null, null, null, { rejectUnauthorized: true })
    : grpc.credentials.createInsecure();
  return new Service(`${host}:${port}`, credentials, {
    'grpc.enable_http_proxy': 0,
    'grpc.enable_retries': 0,
    'grpc.max_send_message_length': MAX_GRPC_REQUEST_BYTES,
    'grpc.max_receive_message_length': MAX_GRPC_RESPONSE_BYTES,
  });
}
