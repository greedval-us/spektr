import grpc from '@grpc/grpc-js';
import { isPositiveId, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { MAX_GRPC_REQUEST_BYTES } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { rpcError, TelegramError } from './errors.js';
import { TelegramSessions } from './protocol.js';

export function validReference(reference) {
  return typeof reference === 'string' && reference.length > 0 && reference.length <= TELEGRAM_LIMIT.targetReferenceCodeUnits;
}

export function readReference(reference) {
  if (!validReference(reference)) throw rpcError(grpc.status.INVALID_ARGUMENT);
  return reference;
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

function validatedReply(reply, size) {
  const { targetIds, errorCode } = reply ?? {};
  const complete = errorCode === '' && targetIds?.length === size;
  const interrupted = targetIds?.length < size && Object.hasOwn(grpc.status, errorCode) && grpc.status[errorCode] > 0;
  if ((!complete && !interrupted) || !Array.isArray(targetIds) || !targetIds.every(id => id === '' || isPositiveId(id))) {
    throw new TelegramError(telegramMessages.invalidImportResult);
  }
  return reply;
}

// Capability detection is scoped to this import and its original channel.
export function createTargetSender(call) {
  let batchSupported = true;
  return async (entries, start, refreshMemberships) => {
    if (batchSupported) {
      const batch = nextBatch(entries, start, refreshMemberships);
      if (batch.references.length) {
        try {
          return validatedReply(await call('addTargets', batch), batch.references.length);
        } catch (error) {
          if (error.code !== grpc.status.UNIMPLEMENTED) throw error;
          batchSupported = false;
        }
      }
    }
    try {
      const target = await call('addTarget', { reference: entries[start], refreshMemberships });
      return validatedReply({ targetIds: [target?.id], errorCode: '' }, 1);
    } catch (error) {
      if (error.code === grpc.status.INVALID_ARGUMENT) return { targetIds: [''], errorCode: '' };
      throw error;
    }
  };
}
