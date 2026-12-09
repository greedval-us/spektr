import { isIP } from 'node:net';
import grpc from '@grpc/grpc-js';

export function credentialsRejected(code) {
  return code === grpc.status.UNAUTHENTICATED || code === grpc.status.PERMISSION_DENIED;
}

export function createGrpcClient(Service, { ip, port, tls }) {
  const host = isIP(ip) === 6 ? `[${ip}]` : ip;
  const credentials = tls
    ? grpc.credentials.createSsl(null, null, null, { rejectUnauthorized: true })
    : grpc.credentials.createInsecure();
  return new Service(`${host}:${port}`, credentials, {
    'grpc.enable_http_proxy': 0,
    'grpc.enable_retries': 0,
  });
}
