import grpc from '@grpc/grpc-js';
import { participationMessages, rpcMessages, targetActionMessages, telegramMessages } from '../resources/telegram.js';

export class TelegramError extends Error {}

export function rpcError(code, method, metadata) {
  let message = targetActionMessages[method]?.[code] ?? rpcMessages[code] ?? telegramMessages.rpcFailed;
  if (method === 'setParticipation' && code === grpc.status.FAILED_PRECONDITION) {
    const [reason] = metadata?.get('spektr-participation-reason') ?? [];
    message = Object.hasOwn(participationMessages, reason) ? participationMessages[reason] : telegramMessages.cannotSetParticipation;
  }
  const error = new TelegramError(message);
  error.code = code;
  return error;
}
