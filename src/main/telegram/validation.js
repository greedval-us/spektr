import { CHAT_ID_PATTERN, isPositiveId, MIN_CHAT_ID, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';

export function field(value, maxBytes) {
  if (typeof value !== 'string' || !value.length || Buffer.byteLength(value) > maxBytes) {
    throw new TelegramError(telegramMessages.invalidField);
  }
  return value;
}

export function targetPage(input) {
  const beforeId = input?.beforeId || '';
  if (beforeId) field(beforeId, TELEGRAM_LIMIT.cursorBytes);
  const limit = input?.limit ?? 0;
  if (!Number.isInteger(limit) || limit < 0 || limit > TELEGRAM_LIMIT.maxPageSize) {
    throw new TelegramError(telegramMessages.invalidPageSize);
  }
  return { beforeId, limit };
}

export function readAccountName(input) {
  return field(input?.accountName, TELEGRAM_LIMIT.accountNameBytes);
}

export function readTargetId(input) {
  if (!isPositiveId(input?.id)) throw new TelegramError(telegramMessages.invalidField);
  return input.id;
}

export function readChatId(input) {
  const chatId = input?.chatId;
  if (typeof chatId !== 'string' || !CHAT_ID_PATTERN.test(chatId) || BigInt(chatId) < MIN_CHAT_ID) {
    throw new TelegramError(telegramMessages.invalidChatId);
  }
  return chatId;
}
