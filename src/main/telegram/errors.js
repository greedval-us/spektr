import grpc from '@grpc/grpc-js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { participationMessages, rpcMessages, rpcMethodMessages, telegramMessages } from '../resources/telegram.js';

export class TelegramError extends Error {}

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
