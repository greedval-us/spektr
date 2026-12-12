import grpc from '@grpc/grpc-js';
import { MAX_MATCH_STREAM_BYTES } from '../config/transport.js';
import { rpcError } from './errors.js';
import { encodeRequest } from './protocol.js';

export async function readMatchStream(client, request, metadata, deadline, calls) {
  const { method, bytes } = encodeRequest('streamMatch', request);
  const page = { collections: [], items: [], nextBeforeId: '' };
  let complete = false;
  let received = 0;
  const call = client.makeServerStreamRequest(method.path, input => input, buffer => {
    received += buffer.length;
    return method.responseDeserialize(buffer);
  }, bytes, metadata, { deadline });
  calls.add(call);
  try {
    for await (const frame of call) {
      if (received > MAX_MATCH_STREAM_BYTES) throw rpcError(grpc.status.OUT_OF_RANGE);
      if (complete) throw rpcError(grpc.status.DATA_LOSS);
      if (!frame.items.length && !frame.collections.length) {
        complete = true;
        page.nextBeforeId = frame.nextBeforeId;
      }
      for (const label of frame.collections) page.collections.push(label);
      for (const item of frame.items) {
        const first = page.items[0];
        if (!first) page.items.push(item);
        else if (first.id === item.id) {
          for (const reason of item.reasons) first.reasons.push(reason);
        } else throw rpcError(grpc.status.DATA_LOSS);
      }
    }
    if (!complete) throw rpcError(grpc.status.DATA_LOSS);
    return page;
  } catch (error) {
    call.cancel();
    throw rpcError(error.code, 'streamMatch');
  } finally {
    calls.delete(call);
  }
}
