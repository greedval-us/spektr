import grpc from '@grpc/grpc-js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { loginReasons, rpcMetadata } from '../../shared/contracts/transport.js';
import { loginMessages, participationMessages, rpcMessages, rpcMethodMessages, telegramMessages } from '../resources/telegram.js';

export class TelegramError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }

  // IPC accepts only known status names, never gRPC details, metadata or stack traces.
  get publicCode() {
    return Number.isInteger(this.code) ? grpc.status[this.code] ?? 'UNKNOWN' : 'UNKNOWN';
  }

  static invalidInput(message = telegramMessages.invalidField) {
    return new TelegramError(message, grpc.status.INVALID_ARGUMENT);
  }
}

export { isLegacyOversize } from './legacy-grpc.js';

export function rpcError(code, method, metadata) {
  let message = rpcMethodMessages[method]?.[code] ?? rpcMessages[code] ?? telegramMessages.rpcFailed;
  if (method === 'createSession') {
    const [reason] = metadata?.get(rpcMetadata.login) ?? [];
    if (Object.hasOwn(loginReasons, reason) && grpc.status[loginReasons[reason]] === code) message = loginMessages[reason];
  }
  if (method === 'createSession' && code === grpc.status.RESOURCE_EXHAUSTED) {
    const [seconds] = metadata?.get(rpcMetadata.retryAfter) ?? [];
    if (typeof seconds === 'string' && /^[1-9]\d*$/.test(seconds) && Number(seconds) <= TELEGRAM_LIMIT.maxLoginRetrySeconds) {
      message = telegramMessages.loginRetryAfter(seconds);
    }
  }
  if (method === 'setParticipationChecked' && code === grpc.status.FAILED_PRECONDITION) {
    const [reason] = metadata?.get(rpcMetadata.participation) ?? [];
    message = Object.hasOwn(participationMessages, reason) ? participationMessages[reason] : telegramMessages.cannotSetParticipation;
  }
  return new TelegramError(message, code);
}
