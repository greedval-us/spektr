import grpc from '@grpc/grpc-js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { participationMessages, rpcMessages, rpcMethodMessages, telegramMessages } from '../resources/telegram.js';

export class TelegramError extends Error {}

// grpc-js reports oversize legacy replies with the same status as rate limits.
// Only this transport-specific diagnostic allows a smaller page retry.
export function isLegacyOversize(error) {
  return error?.code === grpc.status.RESOURCE_EXHAUSTED &&
    typeof error.details === 'string' && error.details.startsWith('Received message larger than max');
}

export function rpcError(code, method, metadata) {
  let message = rpcMethodMessages[method]?.[code] ?? rpcMessages[code] ?? telegramMessages.rpcFailed;
  if (method === 'createSession' && code === grpc.status.RESOURCE_EXHAUSTED) {
    const [seconds] = metadata?.get('spektr-retry-after-seconds') ?? [];
    if (typeof seconds === 'string' && /^[1-9]\d*$/.test(seconds) && Number(seconds) <= TELEGRAM_LIMIT.maxLoginRetrySeconds) {
      message = telegramMessages.loginRetryAfter(seconds);
    }
  }
  if (method === 'setParticipation' && code === grpc.status.FAILED_PRECONDITION) {
    const [reason] = metadata?.get('spektr-participation-reason') ?? [];
    message = Object.hasOwn(participationMessages, reason) ? participationMessages[reason] : telegramMessages.cannotSetParticipation;
  }
  const error = new TelegramError(message);
  error.code = code;
  return error;
}
