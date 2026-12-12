// @ts-check
import grpc from '@grpc/grpc-js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { loginReasons, rpcMetadata } from '../../shared/contracts/transport.js';
import { loginMessages, participationMessages, rpcMessages, rpcMethodMessages, telegramMessages } from '../resources/telegram.js';

/** @param {unknown} error @param {grpc.status} code */
export function hasRpcCode(error, code) {
  return error !== null && typeof error === 'object' && 'code' in error && error.code === code;
}

export class TelegramError extends Error {
  /** @param {string} message @param {grpc.status} [code] */
  constructor(message, code) {
    super(message);
    this.code = code;
  }

  // IPC accepts only known status names, never gRPC details, metadata or stack traces.
  get publicCode() {
    return this.code !== undefined && Number.isInteger(this.code) ? grpc.status[this.code] ?? 'UNKNOWN' : 'UNKNOWN';
  }

  /** @param {string} [message] */
  static invalidResponse(message = telegramMessages.invalidResponse) {
    return new TelegramError(message, grpc.status.DATA_LOSS);
  }

  /** @param {string} [message] */
  static invalidInput(message = telegramMessages.invalidField) {
    return new TelegramError(message, grpc.status.INVALID_ARGUMENT);
  }
}

export { isLegacyOversize } from './legacy-grpc.js';

/** @param {grpc.status} code @param {grpc.Metadata} [metadata] */
function loginMessage(code, metadata) {
  if (code === grpc.status.RESOURCE_EXHAUSTED) {
    const [seconds] = metadata?.get(rpcMetadata.retryAfter) ?? [];
    if (typeof seconds === 'string' && /^[1-9]\d*$/.test(seconds) && Number(seconds) <= TELEGRAM_LIMIT.maxLoginRetrySeconds) {
      return telegramMessages.loginRetryAfter(seconds);
    }
  }
  const [reason] = metadata?.get(rpcMetadata.login) ?? [];
  if (typeof reason !== 'string' || !Object.hasOwn(loginReasons, reason)) return;
  const key = /** @type {keyof typeof loginReasons} */ (reason);
  if (grpc.status[loginReasons[key]] === code) return loginMessages[key];
}

/** @param {grpc.Metadata} [metadata] */
function participationMessage(metadata) {
  const [reason] = metadata?.get(rpcMetadata.participation) ?? [];
  if (typeof reason !== 'string' || !Object.hasOwn(participationMessages, reason)) return telegramMessages.cannotSetParticipation;
  return participationMessages[/** @type {keyof typeof participationMessages} */ (reason)];
}

/** @type {Record<string, Partial<Record<grpc.status, string>>>} */
const methodMessages = rpcMethodMessages;
/** @type {Partial<Record<grpc.status, string>>} */
const statusMessages = rpcMessages;

/** @param {grpc.status} code @param {string} [method] @param {grpc.Metadata} [metadata] */
export function rpcError(code, method = '', metadata) {
  let message;
  if (method === 'createSession') message = loginMessage(code, metadata);
  if (method === 'setParticipationChecked' && code === grpc.status.FAILED_PRECONDITION) {
    message = participationMessage(metadata);
  }
  return new TelegramError(message ?? methodMessages[method]?.[code] ?? statusMessages[code] ?? telegramMessages.rpcFailed, code);
}

/** @param {unknown} error @param {string} method */
export function transportError(error, method) {
  if (error instanceof TelegramError) return error;
  if (!error || typeof error !== 'object') return rpcError(grpc.status.UNKNOWN, method);
  const code = 'code' in error && typeof error.code === 'number' ? error.code : grpc.status.UNKNOWN;
  const metadata = 'metadata' in error && error.metadata instanceof grpc.Metadata ? error.metadata : undefined;
  return rpcError(code, method, metadata);
}
