import grpc from '@grpc/grpc-js';
import { MAX_RESPONSE_STREAM_BYTES } from '../config/transport.js';
import { rpcError, TelegramError, transportError } from './errors.js';
import { encodeRequest } from './protocol.js';

/** @template {import('./wire.ts').ResponseStream} M
 * @param {M} name @param {import('@grpc/grpc-js').Client} client @param {import('./wire.ts').ReadRequest} request
 * @param {import('@grpc/grpc-js').Metadata} metadata @param {number} deadline @param {import('./wire.ts').PendingCalls} calls
 * @param {(frame: import('./wire.ts').WireOutput<M>) => void} accept */
export async function readResponseStream(name, client, request, metadata, deadline, calls, accept) {
  const { method, bytes } = encodeRequest(name, request);
  let received = 0;
  const call = client.makeServerStreamRequest(method.path, input => input, buffer => {
    received += buffer.length;
    return /** @type {import('./wire.ts').WireOutput<M>} */ (method.responseDeserialize(buffer));
  }, bytes, metadata, { deadline });
  calls.add(call);
  try {
    for await (const frame of call) {
      if (received > MAX_RESPONSE_STREAM_BYTES) throw rpcError(grpc.status.OUT_OF_RANGE);
      accept(frame);
    }
  } catch (error) {
    call.cancel();
    // Reclassify malformed frames with the streaming method's user-facing error.
    if (error instanceof TelegramError && error.code !== undefined) throw rpcError(error.code, name);
    throw transportError(error, name);
  } finally {
    calls.delete(call);
  }
}

/** @param {import('./wire.ts').CatalogStream} name @param {import('@grpc/grpc-js').Client} client @param {import('./wire.ts').ReadRequest} request
 * @param {import('@grpc/grpc-js').Metadata} metadata @param {number} deadline @param {import('./wire.ts').PendingCalls} calls */
export async function readCatalogStream(name, client, request, metadata, deadline, calls) {
  /** @type {import('./wire.ts').WireOutput<import('./wire.ts').CatalogStream> | undefined} */
  let page;
  await readResponseStream(name, client, request, metadata, deadline, calls, frame => {
    if (!page) page = frame;
    else {
      for (const entry of frame.collections) page.collections.push(entry);
      if ('rules' in frame && 'rules' in page) {
        for (const rule of frame.rules) page.rules.push(rule);
      } else if ('scenarios' in frame && 'scenarios' in page) {
        for (const scenario of frame.scenarios) page.scenarios.push(scenario);
      } else throw rpcError(grpc.status.DATA_LOSS, name);
    }
  });
  if (!page) throw rpcError(grpc.status.DATA_LOSS, name);
  return page;
}
