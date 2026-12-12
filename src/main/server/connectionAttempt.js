import grpc from '@grpc/grpc-js';
import { connectionMessages } from '../resources/connection.js';
import { credentialsRejected } from './grpcClient.js';

async function connectOrProbe(telegram, enrollment, endpoint, signal) {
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

export async function attemptConnection({ telegram, enrollment, store }, target, signal, probeTimedOut) {
  try {
    await connectOrProbe(telegram, enrollment, target, signal);
    return { success: true, probeTimedOut: false, message: '' };
  } catch (error) {
    if (signal.aborted) return;
    if (telegram.state().configured) {
      // A single slow probe must not cancel an active login or unrelated RPCs.
      if (error.code === grpc.status.DEADLINE_EXCEEDED && !probeTimedOut) {
        return { success: false, probeTimedOut: true, message: '' };
      }
      telegram.reset();
      if (credentialsRejected(error.code)) {
        try { store.clearServerCredentials(); } catch { /* Restore reports inaccessible profile storage. */ }
      }
    }
    const message = error.code === grpc.status.UNIMPLEMENTED ? connectionMessages.serverOutdated : connectionMessages.reconnecting;
    return { success: false, probeTimedOut: false, message };
  }
}
