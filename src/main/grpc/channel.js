import grpc from '@grpc/grpc-js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { createGrpcClient } from '../connection/grpcClient.js';
import { createTelegramCalls } from './telegram-calls.js';
import { encodeRequest, TelegramSessions } from './protocol.js';
import { readMatchStream } from './match-stream.js';
import { readCatalogStream } from './response-stream.js';

export function createTelegramChannel(target, token) {
  const client = createGrpcClient(TelegramSessions, target);
  const metadata = new grpc.Metadata();
  metadata.set('authorization', 'Bearer ' + token);
  const calls = new Set();
  let supportsPing = true;

  async function invoke(name, request, deadline) {
    const { method, bytes, metadata: headers } = encodeRequest(name, request, metadata);
    let call;
    try {
      return await new Promise((resolve, reject) => {
        // Send the exact bytes checked above without running protobuf a second time.
        call = client.makeUnaryRequest(method.path, buffer => buffer, method.responseDeserialize, bytes,
          headers, { deadline }, (error, response) => error ? reject(error) : resolve(response));
        calls.add(call);
      });
    } finally {
      calls.delete(call);
    }
  }

  const unary = createTelegramCalls({
    invoke,
    readCatalog: (stream, request, deadline) => readCatalogStream(stream, client, request, metadata, deadline, calls),
    readMatches: (request, deadline) => readMatchStream(client, request, metadata, deadline, calls),
  });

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
