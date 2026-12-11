import grpc from '@grpc/grpc-js';
import { connectionMessages } from '../resources/connection.js';
import { credentialsRejected } from './grpcClient.js';

export async function connectOrProbe(telegram, enrollment, endpoint, signal) {
  const { configured, remembered } = telegram.state();
  if (configured) return telegram.probe();
  if (remembered) {
    const restored = await telegram.restore();
    if (signal.aborted || restored.configured) return;
    if (restored.remembered) throw new Error(connectionMessages.restoreFailed);
  }
  const token = await enrollment.request(endpoint, signal);
  if (signal.aborted || !token) return;
  await telegram.configure({ port: endpoint.port, tls: endpoint.tls, token });
  if (!signal.aborted) enrollment.clear();
}

export function handleConnectionFailure(error, telegram, store) {
  if (telegram.state().configured) {
    telegram.reset();
    if (credentialsRejected(error.code)) {
      try { store.clearServerCredentials(); } catch { /* Restore reports inaccessible profile storage. */ }
    }
  }
  return error.code === grpc.status.UNIMPLEMENTED ? connectionMessages.serverOutdated : connectionMessages.reconnecting;
}
