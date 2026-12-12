import { isNegativeId, isPositiveId, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';

export function field(value, maxBytes) {
  if (typeof value !== 'string' || !value.length || Buffer.byteLength(value) > maxBytes) {
    throw TelegramError.invalidInput();
  }
  return value;
}

export function targetPage(input) {
  const beforeId = input?.beforeId || '';
  if (beforeId) field(beforeId, TELEGRAM_LIMIT.cursorBytes);
  const limit = input?.limit ?? 0;
  if (!Number.isInteger(limit) || limit < 0 || limit > TELEGRAM_LIMIT.maxPageSize) {
    throw TelegramError.invalidInput(telegramMessages.invalidPageSize);
  }
  return { beforeId, limit };
}

export function readAccountName(input) {
  return field(input?.accountName, TELEGRAM_LIMIT.accountNameBytes);
}

export function readExpectedUserId(input) {
  if (!isPositiveId(input?.expectedUserId)) throw TelegramError.invalidInput();
  return input.expectedUserId;
}

export function readTargetId(input) {
  if (!isPositiveId(input?.id)) throw TelegramError.invalidInput();
  return input.id;
}

export function readChatId(input) {
  const chatId = input?.chatId;
  if (!isNegativeId(chatId)) {
    throw TelegramError.invalidInput(telegramMessages.invalidChatId);
  }
  return chatId;
}
