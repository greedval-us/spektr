import grpc from '@grpc/grpc-js';
import { telegramPages } from '../../shared/contracts/limits.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { hasRpcCode, rpcError, transportError, TelegramError } from './errors.js';
import { isLegacyOversize } from './legacy-grpc.js';

// A large directory stays large across refreshes. Remember a working stream
// only for this catalog, on this channel, after the first complete response.
/** @param {import('./wire.ts').CatalogStream} stream @param {import('./wire.ts').CallDriver['readCatalog']} readCatalog @returns {import('./wire.ts').PageReader} */
function catalogReader(stream, readCatalog) {
  let streaming = false;
  return async (invoke, request, deadline) => {
    // An acknowledged directory lets ListRules return only the requested rows.
    if (!streaming || request.knownCollectionsVersion) {
      try {
        return await invoke(request);
      } catch (error) {
        if (error instanceof TelegramError || (!hasRpcCode(error, grpc.status.OUT_OF_RANGE) && !isLegacyOversize(error))) throw error;
      }
    }
    const page = await readCatalog(stream, request, deadline);
    streaming = true;
    return page;
  };
}

/** @param {import('./wire.ts').CallDriver['readMatches']} readMatches @returns {import('./wire.ts').PageReader} */
function matchReader(readMatches) {
  return async (invoke, request, deadline) => {
    for (;;) {
      try {
        return await invoke(request);
      } catch (error) {
        if (error instanceof TelegramError) throw error;
        if (hasRpcCode(error, grpc.status.OUT_OF_RANGE)) return readMatches(request, deadline);
        if (!isLegacyOversize(error)) throw error;
        const limit = request.limit || telegramPages.defaultSize;
        if (limit <= 1) throw rpcError(grpc.status.OUT_OF_RANGE, 'listMatches');
        request = { ...request, limit: Math.floor(limit / 2) };
      }
    }
  };
}

/** @param {import('./wire.ts').CallDriver} driver @returns {import('./wire.ts').ChannelCall} */
export function createTelegramCalls({ invoke, readMatches, readCatalog }) {
  /** @type {Map<string, import('./wire.ts').PageReader>} */
  const readers = new Map([
    ['listRules', catalogReader('streamRules', readCatalog)],
    ['listCaptureScenarios', catalogReader('streamCaptureScenarios', readCatalog)],
    ['listMatches', matchReader(readMatches)],
  ]);
  return async function dispatch(name, request, timeoutMs = REQUEST_TIMEOUT.unaryMs) {
    const deadline = Date.now() + timeoutMs;
    /** @param {import('./wire.ts').TransportRequest} input */
    const send = input => invoke(name, input, deadline);
    const read = readers.get(name);
    try {
      // Dynamic dispatch is confined to this boundary. Protobuf selects the decoder by method.
      const result = await (read ? read(send, /** @type {import('./wire.ts').ReadRequest} */ (request), deadline) : send(request));
      return /** @type {import('./wire.ts').WireOutput<typeof name>} */ (result);
    } catch (error) {
      if (error instanceof TelegramError) throw error;
      throw transportError(error, name);
    }
  };
}
