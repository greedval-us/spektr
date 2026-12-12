import grpc from '@grpc/grpc-js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { createGrpcClient } from '../server/grpcClient.js';
import { isLegacyOversize, rpcError, TelegramError } from './errors.js';
import { encodeRequest, TelegramSessions } from './protocol.js';
import { readMatchStream } from './match-stream.js';
import { readCatalogStream } from './response-stream.js';

const catalogs = new Map([['listRules', 'streamRules'], ['listCaptureScenarios', 'streamCaptureScenarios']]);

export function createTelegramChannel(target, token) {
  const client = createGrpcClient(TelegramSessions, target);
  const metadata = new grpc.Metadata();
  metadata.set('authorization', 'Bearer ' + token);
  const calls = new Set();
  const streaming = new Set();
  let supportsPing = true;

  async function invoke(name, request, deadline) {
    const { method, bytes } = encodeRequest(name, request);
    let call;
    try {
      return await new Promise((resolve, reject) => {
        // Send the exact bytes checked above without running protobuf a second time.
        call = client.makeUnaryRequest(method.path, buffer => buffer, method.responseDeserialize, bytes,
          metadata, { deadline }, (error, response) => error ? reject(error) : resolve(response));
        calls.add(call);
      });
    } finally {
      calls.delete(call);
    }
  }

  async function unary(name, request, timeoutMs = REQUEST_TIMEOUT.unaryMs) {
    const deadline = Date.now() + timeoutMs;
    const stream = catalogs.get(name);
    const readCatalog = () => readCatalogStream(stream, client, request, metadata, deadline, calls);
    if (stream && streaming.has(name)) return readCatalog();
    while (true) {
      try {
        return await invoke(name, request, deadline);
      } catch (error) {
        if (error instanceof TelegramError) throw error;
        if (stream && (error.code === grpc.status.OUT_OF_RANGE || isLegacyOversize(error))) {
          const page = await readCatalog();
          streaming.add(name);
          return page;
        }
        if (name === 'listMatches') {
          if (error.code === grpc.status.OUT_OF_RANGE) {
            return readMatchStream(client, request, metadata, deadline, calls);
          }
          // Only retry the legacy server's oversized response, never a rate limit.
          if (isLegacyOversize(error)) {
            if (request.limit === 1) throw rpcError(grpc.status.OUT_OF_RANGE, name);
            request = { ...request, limit: Math.max(1, Math.floor(request.limit / 2)) };
            continue;
          }
        }
        throw rpcError(error.code, name, error.metadata);
      }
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
