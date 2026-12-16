import { updateSource } from './updates.js';
import grpc from '@grpc/grpc-js';
import { hasRpcCode } from './errors.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { createGrpcClient } from '../connection/grpcClient.js';
import { createTelegramCalls } from './telegram-calls.js';
import { encodeRequest, TelegramSessions } from './protocol.js';
import { readMatchStream } from './match-stream.js';
import { readCatalogStream } from './response-stream.js';

/** @param {import('../connection/ports.ts').ServerTarget} target @param {string} token */
export function createTelegramChannel(target, token) {
  const client = createGrpcClient(TelegramSessions, target);
  const metadata = new grpc.Metadata();
  metadata.set('authorization', 'Bearer ' + token);
  /** @type {import('./wire.ts').PendingCalls} */
  const calls = new Set();
  let supportsPing = true;

  /** @param {import('./wire.ts').UnaryMethod} name @param {import('./wire.ts').TransportRequest} request @param {number} deadline */
  async function invoke(name, request, deadline) {
    const { method, bytes, metadata: headers } = encodeRequest(name, request, metadata);
    /** @type {grpc.ClientUnaryCall | undefined} */
    let call;
    try {
      /** @type {Promise<object>} */
      const pending = new Promise((resolve, reject) => {
        // Send the exact bytes checked above without running protobuf a second time.
        call = client.makeUnaryRequest(method.path, buffer => buffer, method.responseDeserialize, bytes,
          headers ?? metadata, { deadline }, (error, response) => {
            if (error) reject(error);
            else if (!response) reject(new Error('Missing unary reply'));
            else resolve(response);
          });
        calls.add(call);
      });
      return await pending;
    } finally {
      if (call) calls.delete(call);
    }
  }

  const unary = createTelegramCalls({
    invoke,
    readCatalog: (stream, request, deadline) => readCatalogStream(stream, client, request, metadata, deadline, calls),
    readMatches: (request, deadline) => readMatchStream(client, request, metadata, deadline, calls),
  });

  /** @param {number} [timeoutMs] */
  async function probe(timeoutMs) {
    if (supportsPing) {
      try {
        await unary('ping', {}, timeoutMs);
        return;
      } catch (error) {
        if (!hasRpcCode(error, grpc.status.UNIMPLEMENTED)) throw error;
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

  return { updates: updateSource(client, metadata, calls), target, unary, probe, openLoginStream, close };
}
