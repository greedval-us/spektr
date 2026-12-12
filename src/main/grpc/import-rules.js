// @ts-check
/** @import { BoundCall, WireInput, WireOutput } from './wire.ts' */
/** @typedef {BoundCall<'saveRule' | 'importRules'>} ImportCall */
/** @typedef {WireInput<'saveRule'>} SaveRule */
import grpc from '@grpc/grpc-js';
import { telegramMessages } from '../resources/telegram.js';
import { hasRpcCode, rpcError, TelegramError } from './errors.js';
import { nextBatch } from './rule-requests.js';

/** @param {WireOutput<'importRules'>} reply @param {number} count */
function validReply(reply, count) {
  if (!reply) return false;
  const { added, duplicates, failedRow, errorCode } = reply;
  if (![added, duplicates, failedRow].every(value => Number.isInteger(value) && value >= 0)) return false;
  if (failedRow === 0) return added + duplicates === count && errorCode === '';
  return failedRow <= count && added + duplicates === failedRow - 1 &&
    (errorCode === 'INVALID_ARGUMENT' || errorCode === 'NOT_FOUND');
}

/** @param {unknown} error */
function message(error) {
  return error instanceof TelegramError ? error.message : telegramMessages.importFailed;
}

/** @param {SaveRule} rule @param {ImportCall} call @returns {Promise<'added' | 'duplicates'>} */
async function saveSingle(rule, call) {
  try {
    await call('saveRule', rule);
    return 'added';
  } catch (error) {
    if (hasRpcCode(error, grpc.status.ALREADY_EXISTS)) return 'duplicates';
    throw error;
  }
}

/** @param {SaveRule[]} requests @param {ImportCall} call */
export async function importRuleRequests(requests, call) {
  const result = { added: 0, duplicates: 0, error: '', failedRule: 0 };
  let batchSupported = true;
  for (let start = 0; start < requests.length;) {
    const rules = batchSupported ? nextBatch(requests, start) : [];
    // A single SaveRule can fit even when its repeated-message wrapper cannot.
    if (rules.length === 0) {
      try {
        const rule = requests[start];
        if (!rule) throw TelegramError.invalidInput();
        const outcome = await saveSingle(rule, call);
        result[outcome]++;
        start++;
      } catch (error) {
        return { ...result, error: message(error), failedRule: start + 1 };
      }
      continue;
    }

    let reply;
    try {
      reply = await call('importRules', { rules });
    } catch (error) {
      if (hasRpcCode(error, grpc.status.UNIMPLEMENTED)) {
        batchSupported = false;
        continue;
      }
      return { ...result, error: message(error) };
    }
    if (!validReply(reply, rules.length)) return { ...result, error: telegramMessages.invalidImportResult };
    result.added += reply.added;
    result.duplicates += reply.duplicates;
    if (reply.failedRow) {
      const code = reply.errorCode === 'NOT_FOUND' ? grpc.status.NOT_FOUND : grpc.status.INVALID_ARGUMENT;
      return { ...result, error: rpcError(code).message, failedRule: start + reply.failedRow };
    }
    start += rules.length;
  }
  return result;
}
