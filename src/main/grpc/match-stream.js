import grpc from '@grpc/grpc-js';
import { readResponseStream } from './response-stream.js';
import { rpcError } from './errors.js';

export async function readMatchStream(client, request, metadata, deadline, calls) {
  const page = { collections: [], items: [], nextBeforeId: '' };
  let complete = false;
  await readResponseStream('streamMatch', client, request, metadata, deadline, calls, frame => {
    if (complete) throw rpcError(grpc.status.DATA_LOSS);
    if (!frame.items.length && !frame.collections.length) {
      complete = true;
      page.nextBeforeId = frame.nextBeforeId;
      page.collectionsVersion = frame.collectionsVersion;
    }
    for (const label of frame.collections) page.collections.push(label);
    for (const item of frame.items) {
      const first = page.items[0];
      if (!first) page.items.push(item);
      else if (first.id === item.id) {
        for (const reason of item.reasons) first.reasons.push(reason);
      } else throw rpcError(grpc.status.DATA_LOSS);
    }
  });
  if (!complete) throw rpcError(grpc.status.DATA_LOSS, 'streamMatch');
  return page;
}
