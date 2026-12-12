import grpc from '@grpc/grpc-js';
import { telegramPages } from '../../shared/contracts/limits.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { rpcError, TelegramError } from './errors.js';
import { isLegacyOversize } from './legacy-grpc.js';

// A large directory stays large across refreshes. Remember a working stream
// only for this catalog, on this channel, after the first complete response.
function catalogReader(stream, readCatalog) {
  let streaming = false;
  return async (invoke, request, deadline) => {
    if (!streaming) {
      try {
        return await invoke(request);
      } catch (error) {
        if (error instanceof TelegramError || (error.code !== grpc.status.OUT_OF_RANGE && !isLegacyOversize(error))) throw error;
      }
    }
    const page = await readCatalog(stream, request, deadline);
    streaming = true;
    return page;
  };
}

function matchReader(readMatches) {
  return async (invoke, request, deadline) => {
    for (;;) {
      try {
        return await invoke(request);
      } catch (error) {
        if (error instanceof TelegramError) throw error;
        if (error.code === grpc.status.OUT_OF_RANGE) return readMatches(request, deadline);
        if (!isLegacyOversize(error)) throw error;
        const limit = request.limit || telegramPages.defaultSize;
        if (limit <= 1) throw rpcError(grpc.status.OUT_OF_RANGE, 'listMatches');
        request = { ...request, limit: Math.floor(limit / 2) };
      }
    }
  };
}

export function createTelegramCalls({ invoke, readMatches, readCatalog }) {
  const readers = new Map([
    ['listRules', catalogReader('streamRules', readCatalog)],
    ['listCaptureScenarios', catalogReader('streamCaptureScenarios', readCatalog)],
    ['listMatches', matchReader(readMatches)],
  ]);
  return async (name, request, timeoutMs = REQUEST_TIMEOUT.unaryMs) => {
    const deadline = Date.now() + timeoutMs;
    const send = input => invoke(name, input, deadline);
    const read = readers.get(name);
    try {
      return await (read ? read(send, request, deadline) : send(request));
    } catch (error) {
      if (error instanceof TelegramError) throw error;
      throw rpcError(error.code, name, error.metadata);
    }
  };
}
