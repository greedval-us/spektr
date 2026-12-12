import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { MAX_GRPC_REQUEST_BYTES } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { loginChallengeKinds } from '../../shared/contracts/telegram.js';

const proto = fileURLToPath(new URL('../../../proto/spektr/v1/telegram_sessions.proto', import.meta.url));
const definition = loader.loadSync(proto, { oneofs: true, defaults: true, enums: String, longs: String });
const { TelegramSessions, LoginChallenge } = grpc.loadPackageDefinition(definition).spektr.v1;
export { TelegramSessions };
export const challengeKinds = loginChallengeKinds(LoginChallenge);

const methods = new Map(Object.values(TelegramSessions.service).map(method => [method.originalName, method]));

export function encodeRequest(name, request) {
  const method = methods.get(name);
  const bytes = method.requestSerialize(request);
  if (bytes.length > MAX_GRPC_REQUEST_BYTES) {
    const message = name === 'saveRule' ? telegramMessages.ruleTooLarge : telegramMessages.requestTooLarge;
    throw new TelegramError(message(MAX_GRPC_REQUEST_BYTES / 1024));
  }
  return { method, bytes };
}
