// @ts-check
/** @import { ProtoGrpcType } from '../../../.cache/grpc/telegram_sessions.js' */
/** @import { WireMethod, WireInput } from './wire.ts' */
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { MAX_GRPC_REQUEST_BYTES } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { loginChallengeKinds } from '../../shared/contracts/telegram.js';
import { rpcMetadata } from '../../shared/contracts/transport.js';

const proto = fileURLToPath(new URL('../../../proto/spektr/v1/telegram_sessions.proto', import.meta.url));
const definition = loader.loadSync(proto, { oneofs: true, defaults: true, enums: String, longs: String });
const loaded = /** @type {grpc.GrpcObject & ProtoGrpcType} */ (grpc.loadPackageDefinition(definition));
const { TelegramSessions, LoginChallenge } = loaded.spektr.v1;
export { TelegramSessions };
export const challengeKinds = loginChallengeKinds(LoginChallenge);

/** @type {Map<string, grpc.MethodDefinition<object, object>>} */
const methods = new Map();
for (const method of Object.values(TelegramSessions.service)) {
  if (method.originalName) methods.set(method.originalName, method);
}

// Choose the alternate method before dispatch. Moving the identity into headers
// leaves the same body budget as a create, even for 64-bit IDs and versions.
/** @param {WireInput<'saveRule'>} request @param {grpc.Metadata} [metadata] */
function encodeReplacement({ id, version, ...fields }, metadata) {
  if (!id || !version) return;
  const headers = metadata?.clone() ?? new grpc.Metadata();
  headers.set(rpcMetadata.ruleId, id);
  headers.set(rpcMetadata.ruleVersion, version);
  return encodeRequest('replaceRule', { id: '', ...fields }, headers);
}

/**
 * @template {WireMethod} M
 * @param {M} name
 * @param {WireInput<M>} request
 * @param {grpc.Metadata} [metadata]
 * @returns {{method: grpc.MethodDefinition<object, object>, bytes: Buffer, metadata: grpc.Metadata | undefined}}
 */
export function encodeRequest(name, request, metadata) {
  const method = methods.get(name);
  if (!method) throw new TypeError('Unknown gRPC method');
  let bytes = method.requestSerialize(request);
  if (bytes.length > MAX_GRPC_REQUEST_BYTES && 'knownCollectionsVersion' in request) {
    bytes = method.requestSerialize({ ...request, knownCollectionsVersion: undefined });
  }
  if (bytes.length <= MAX_GRPC_REQUEST_BYTES) return { method, bytes, metadata };
  if (name === 'saveRule' && 'id' in request) {
    const replacement = encodeReplacement(request, metadata);
    if (replacement) return replacement;
  }
  const message = name === 'saveRule' || name === 'replaceRule' ? telegramMessages.ruleTooLarge : telegramMessages.requestTooLarge;
  throw TelegramError.invalidInput(message(MAX_GRPC_REQUEST_BYTES / 1024));
}
