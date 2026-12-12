import grpc from '@grpc/grpc-js';
import { isPositiveId, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { MAX_GRPC_REQUEST_BYTES } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { rpcError, TelegramError } from './errors.js';
import { TelegramSessions } from './protocol.js';

function validReference(reference) {
  return typeof reference === 'string' && reference.length > 0 && reference.length <= TELEGRAM_LIMIT.targetReferenceCodeUnits;
}

export function readReference(reference) {
  if (!validReference(reference)) throw rpcError(grpc.status.INVALID_ARGUMENT);
  return reference;
}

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

function nextBatch(entries, start, refreshMemberships) {
  const { requestSerialize } = TelegramSessions.service.AddTargets;
  const references = [];
  let bytes = requestSerialize({ refreshMemberships }).length;
  for (let i = start; i < entries.length && references.length < TELEGRAM_LIMIT.maxTargetBatchEntries; i++) {
    const reference = entries[i];
    if (!validReference(reference)) break;
    bytes += requestSerialize({ references: [reference] }).length;
    if (bytes > MAX_GRPC_REQUEST_BYTES) break;
    references.push(reference);
  }
  return { references, refreshMemberships };
}

async function addSingle(reference, refreshMemberships, call) {
  try {
    const target = await call('addTarget', { reference, refreshMemberships });
    return { targetIds: [target.id], errorCode: '' };
  } catch (error) {
    if (error.code === grpc.status.INVALID_ARGUMENT) return { targetIds: [''], errorCode: '' };
    throw error;
  }
}

function validReply({ targetIds, errorCode }, size) {
  if (!Array.isArray(targetIds) || !targetIds.every(id => id === '' || isPositiveId(id))) return false;
  if (errorCode === '') return targetIds.length === size;
  return targetIds.length < size && Object.hasOwn(grpc.status, errorCode) && grpc.status[errorCode] > 0;
}

export async function importTargets(text, { unary, activeChannel, isCurrent }) {
  if (typeof text !== 'string') throw new TelegramError(telegramMessages.missingTargets);
  const { lines, duplicates } = parseTargetLines(text);
  const result = { accepted: 0, duplicates, failures: [], remaining: [], interrupted: '' };
  const entries = [...lines.keys()];
  const acceptedIds = new Set();
  let current;
  let batchSupported = true;
  let start = 0;

  function record(id) {
    const reference = entries[start++];
    if (!id) {
      result.failures.push({ line: lines.get(reference), reference, message: telegramMessages.invalidReference });
      result.remaining.push(reference);
    } else if (acceptedIds.has(id)) result.duplicates++;
    else acceptedIds.add(id);
  }

  const call = (method, payload) => unary(method, payload, current);
  while (start < entries.length && !result.interrupted) {
    if (!validReference(entries[start])) {
      record('');
      continue;
    }
    const refresh = !acceptedIds.size;
    const batch = batchSupported && nextBatch(entries, start, refresh);
    try {
      current ??= activeChannel();
      const reply = batch ? await call('addTargets', batch) : await addSingle(entries[start], refresh, call);
      if (!validReply(reply, batch ? batch.references.length : 1)) throw new TelegramError(telegramMessages.invalidImportResult);
      for (const id of reply.targetIds) record(id);
      if (reply.errorCode) result.interrupted = rpcError(grpc.status[reply.errorCode]).message;
    } catch (error) {
      if (current && !isCurrent(current)) result.interrupted = rpcError(grpc.status.CANCELLED).message;
      else if (batch && error.code === grpc.status.UNIMPLEMENTED) batchSupported = false;
      else result.interrupted = error instanceof TelegramError ? error.message : telegramMessages.importFailed;
    }
  }
  result.remaining = result.remaining.concat(entries.slice(start));
  result.accepted = acceptedIds.size;
  return result;
}
