import grpc from '@grpc/grpc-js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { createGrpcClient } from '../server/grpcClient.js';
import { rpcError } from './errors.js';
import { encodeRequest, TelegramSessions } from './protocol.js';

export function createTelegramChannel(target, token) {
  const client = createGrpcClient(TelegramSessions, target);
  const metadata = new grpc.Metadata();
  metadata.set('authorization', 'Bearer ' + token);
  const calls = new Set();
  let supportsPing = true;

  async function unary(name, request, timeoutMs = REQUEST_TIMEOUT.unaryMs) {
    const { method, bytes } = encodeRequest(name, request);
    let call;
    try {
      return await new Promise((resolve, reject) => {
        // Send the exact bytes checked above without running protobuf a second time.
        call = client.makeUnaryRequest(method.path, buffer => buffer, method.responseDeserialize, bytes,
          metadata, { deadline: Date.now() + timeoutMs }, (error, response) => {
            if (error) reject(rpcError(error.code, name, error.metadata));
            else resolve(response);
          });
        calls.add(call);
      });
    } finally {
      calls.delete(call);
    }
  }

  async function probe(timeoutMs) {
    if (supportsPing) {
      try {
        await unary('ping', {}, timeoutMs);
        return;
      } catch (error) {
        if (error.code !== grpc.status.UNIMPLEMENTED) throw error;
        supportsPing = false;
      }
    }
    await unary('listSessions', {}, timeoutMs);
  }

  function openLoginStream() {
    return client.createSession(metadata, { deadline: Date.now() + REQUEST_TIMEOUT.loginStreamMs });
  }

  function close() {
    for (const call of calls) call.cancel();
    client.close();
  }

  return { target, unary, probe, openLoginStream, close };
}
