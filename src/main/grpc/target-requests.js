// @ts-check
/** @import { BoundCall, WireOutput } from './wire.ts' */
import grpc from '@grpc/grpc-js';
import { isPositiveId, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { MAX_GRPC_REQUEST_BYTES } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { hasRpcCode, TelegramError } from './errors.js';
import { TelegramSessions } from './protocol.js';

/** @param {unknown} reference @returns {reference is string} */
export function validReference(reference) {
  return typeof reference === 'string' && reference.length > 0 && reference.length <= TELEGRAM_LIMIT.targetReferenceCodeUnits;
}

/** @param {unknown} reference */
export function readReference(reference) {
  if (!validReference(reference)) throw TelegramError.invalidInput(telegramMessages.invalidReference);
  return reference;
}

/** @param {string[]} entries @param {number} start @param {boolean} refreshMemberships */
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

/** @param {WireOutput<'addTargets'>} reply @param {number} size */
function validatedReply(reply, size) {
  const { targetIds, errorCode, duplicateIndexes = [] } = reply ?? {};
  if (Array.isArray(targetIds) && targetIds.every(id => id === '' || isPositiveId(id))) {
    if (!Array.isArray(duplicateIndexes) || duplicateIndexes.some(i => !Number.isInteger(i) || !targetIds[i])) {
      throw TelegramError.invalidResponse(telegramMessages.invalidImportResult);
    }
    const existing = new Set(duplicateIndexes);
    if (errorCode === '' && targetIds.length === size) return { targetIds, existing, status: grpc.status.OK };
    if (targetIds.length < size && Object.hasOwn(grpc.status, errorCode)) {
      const status = grpc.status[/** @type {keyof typeof grpc.status} */ (errorCode)];
      if (Number.isInteger(status) && status > grpc.status.OK) return { targetIds, existing, status };
    }
  }
  throw TelegramError.invalidResponse(telegramMessages.invalidImportResult);
}

// Capability detection is scoped to this import and its original channel.
/** @param {BoundCall<'addTarget' | 'addTargets'>} call */
export function createTargetSender(call) {
  let batchSupported = true;
  /** @param {string[]} entries @param {number} start @param {boolean} refreshMemberships */
  return async (entries, start, refreshMemberships) => {
    if (batchSupported) {
      const batch = nextBatch(entries, start, refreshMemberships);
      if (batch.references.length) {
        try {
          return validatedReply(await call('addTargets', batch), batch.references.length);
        } catch (error) {
          if (!hasRpcCode(error, grpc.status.UNIMPLEMENTED)) throw error;
          batchSupported = false;
        }
      }
    }
    try {
      const target = await call('addTarget', { reference: readReference(entries[start]), refreshMemberships });
      return validatedReply({ targetIds: [target?.id], duplicateIndexes: [], errorCode: '' }, 1);
    } catch (error) {
      if (hasRpcCode(error, grpc.status.INVALID_ARGUMENT)) {
        return validatedReply({ targetIds: [''], duplicateIndexes: [], errorCode: '' }, 1);
      }
      throw error;
    }
  };
}
