import grpc from '@grpc/grpc-js';
import { telegramMessages } from '../resources/telegram.js';
import { rpcError, TelegramError } from './errors.js';
import { createTargetSender, validReference } from './target-requests.js';

export function parseTargetLines(text) {
  let duplicates = 0;
  const lines = new Map();
  for (const [index, raw] of text.split(/\r\n|[\r\n]/).entries()) {
    const reference = raw.trim();
    if (!reference) continue;
    if (lines.has(reference)) duplicates++;
    else lines.set(reference, index + 1);
  }
  return { lines, duplicates };
}

export async function importTargets(text, { unary, activeChannel, isCurrent }) {
  if (typeof text !== 'string') throw new TelegramError(telegramMessages.missingTargets);
  const { lines, duplicates } = parseTargetLines(text);
  const result = { accepted: 0, duplicates, failures: [], remaining: [], interrupted: '' };
  const entries = [...lines.keys()];
  const acceptedIds = new Set();
  let current;
  let start = 0;

  function record(id) {
    const reference = entries[start++];
    if (!id) {
      result.failures.push({ line: lines.get(reference), reference, message: telegramMessages.invalidReference });
      result.remaining.push(reference);
    } else if (acceptedIds.has(id)) result.duplicates++;
    else acceptedIds.add(id);
  }

  const send = createTargetSender((method, payload) => unary(method, payload, current));
  while (start < entries.length && !result.interrupted) {
    if (!validReference(entries[start])) {
      record('');
      continue;
    }
    try {
      current ??= activeChannel();
      const reply = await send(entries, start, !acceptedIds.size);
      for (const id of reply.targetIds) record(id);
      if (reply.errorCode) result.interrupted = rpcError(grpc.status[reply.errorCode]).message;
    } catch (error) {
      if (current && !isCurrent(current)) result.interrupted = rpcError(grpc.status.CANCELLED).message;
      else result.interrupted = error instanceof TelegramError ? error.message : telegramMessages.importFailed;
    }
  }
  result.remaining = result.remaining.concat(entries.slice(start));
  result.accepted = acceptedIds.size;
  return result;
}
