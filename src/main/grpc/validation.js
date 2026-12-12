// @ts-check
import { isNegativeId, isPositiveId, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';

/** @param {unknown} value @param {number} maxBytes */
export function field(value, maxBytes) {
  if (typeof value !== 'string' || !value.length || Buffer.byteLength(value) > maxBytes) {
    throw TelegramError.invalidInput();
  }
  return value;
}

/** @param {import('../../shared/desktop.ts').Cursor} [input] */
export function targetPage(input) {
  const beforeId = input?.beforeId || '';
  if (beforeId) field(beforeId, TELEGRAM_LIMIT.cursorBytes);
  const limit = input?.limit ?? 0;
  if (!Number.isInteger(limit) || limit < 0 || limit > TELEGRAM_LIMIT.maxPageSize) {
    throw TelegramError.invalidInput(telegramMessages.invalidPageSize);
  }
  return { beforeId, limit };
}

/** @param {{ accountName: string }} input */
export function readAccountName(input) {
  return field(input?.accountName, TELEGRAM_LIMIT.accountNameBytes);
}

/** @param {{ expectedUserId: string }} input */
export function readExpectedUserId(input) {
  if (!isPositiveId(input?.expectedUserId)) throw TelegramError.invalidInput();
  return input.expectedUserId;
}

/** @param {{ id: string }} input */
export function readTargetId(input) {
  if (!isPositiveId(input?.id)) throw TelegramError.invalidInput();
  return input.id;
}

/** @param {{ chatId: string }} input */
export function readChatId(input) {
  const chatId = input?.chatId;
  if (!isNegativeId(chatId)) {
    throw TelegramError.invalidInput(telegramMessages.invalidChatId);
  }
  return chatId;
}
