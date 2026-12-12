// @ts-check
/** @import { WireInput } from './wire.ts' */
import { ruleLimits } from '../../shared/config/ruleCatalog.js';
import { MAX_GRPC_REQUEST_BYTES } from '../config/transport.js';
import { TelegramSessions } from './protocol.js';

const { ImportRules } = TelegramSessions.service;

/** @param {WireInput<'saveRule'>[]} requests @param {number} start */
export function nextBatch(requests, start) {
  const rules = [];
  let bytes = 0;
  for (let index = start; index < requests.length && rules.length < ruleLimits.maxBatchEntries; index++) {
    const rule = requests[index];
    if (!rule) break;
    // Each repeated message contributes its own tag, length prefix and payload.
    bytes += ImportRules.requestSerialize({ rules: [rule] }).length;
    if (bytes > MAX_GRPC_REQUEST_BYTES) break;
    rules.push(rule);
  }
  return rules;
}
