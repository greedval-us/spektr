import grpc from '@grpc/grpc-js';
import { MAX_RESPONSE_STREAM_BYTES } from '../config/transport.js';
import { rpcError } from './errors.js';
import { encodeRequest } from './protocol.js';

export async function readResponseStream(name, client, request, metadata, deadline, calls, accept) {
  const { method, bytes } = encodeRequest(name, request);
  let received = 0;
  const call = client.makeServerStreamRequest(method.path, input => input, buffer => {
    received += buffer.length;
    return method.responseDeserialize(buffer);
  }, bytes, metadata, { deadline });
  calls.add(call);
  try {
    for await (const frame of call) {
      if (received > MAX_RESPONSE_STREAM_BYTES) throw rpcError(grpc.status.OUT_OF_RANGE);
      accept(frame);
    }
  } catch (error) {
    call.cancel();
    throw rpcError(error.code, name);
  } finally {
    calls.delete(call);
  }
}

export async function readCatalogStream(name, client, request, metadata, deadline, calls) {
  const fields = name === 'streamRules' ? ['collections', 'rules'] : ['collections', 'scenarios'];
  let page;
  await readResponseStream(name, client, request, metadata, deadline, calls, frame => {
    if (!page) page = frame;
    else for (const field of fields) {
      for (const entry of frame[field]) page[field].push(entry);
    }
  });
  if (!page) throw rpcError(grpc.status.DATA_LOSS, name);
  return page;
}
