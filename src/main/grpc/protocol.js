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
const { TelegramSessions, LoginChallenge } = grpc.loadPackageDefinition(definition).spektr.v1;
export { TelegramSessions };
export const challengeKinds = loginChallengeKinds(LoginChallenge);

const methods = new Map(Object.values(TelegramSessions.service).map(method => [method.originalName, method]));

export function encodeRequest(name, request, metadata) {
  const method = methods.get(name);
  let bytes = method.requestSerialize(request);
  if (bytes.length > MAX_GRPC_REQUEST_BYTES && request.knownCollectionsVersion !== undefined) {
    bytes = method.requestSerialize({ ...request, knownCollectionsVersion: undefined });
  }
  if (bytes.length > MAX_GRPC_REQUEST_BYTES) {
    if (name === 'saveRule' && request.id && request.version) {
      // Choose the alternate method before dispatch. The body then costs
      // exactly as many bytes as a create, even for 64-bit identities.
      const { id, version, ...fields } = request;
      const headers = metadata?.clone() ?? new grpc.Metadata();
      headers.set(rpcMetadata.ruleId, id);
      headers.set(rpcMetadata.ruleVersion, version);
      return encodeRequest('replaceRule', { id: '', ...fields }, headers);
    }
    const message = name === 'saveRule' || name === 'replaceRule' ? telegramMessages.ruleTooLarge : telegramMessages.requestTooLarge;
    throw new TelegramError(message(MAX_GRPC_REQUEST_BYTES / 1024));
  }
  return { method, bytes, metadata };
}
