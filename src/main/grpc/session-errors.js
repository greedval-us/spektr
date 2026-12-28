// @ts-check
/** @import { Account, Cursor, SessionErrorEntry } from '../../shared/desktop.ts' */
/** @import { WireOutput } from './wire.ts' */
import { ACCOUNT_NAME_PATTERN, isNegativeId, isPositiveId, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { readAccountName } from './validation.js';

const accountPattern = new RegExp('^' + ACCOUNT_NAME_PATTERN + '$');
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/** @param {unknown} value */
function isTimestamp(value) {
  return typeof value === 'string' && utcTimestamp.test(value) && Number.isFinite(Date.parse(value));
}

/** @param {Account & Cursor} input */
export function sessionErrorQuery(input) {
  const accountName = readAccountName(input);
  const { beforeId = '', limit = 0 } = input;
  if (!accountPattern.test(accountName) || (beforeId !== '' && !isPositiveId(beforeId))) {
    throw TelegramError.invalidInput(telegramMessages.invalidField);
  }
  if (!Number.isInteger(limit) || limit < 0 || limit > TELEGRAM_LIMIT.maxPageSize) {
    throw TelegramError.invalidInput(telegramMessages.invalidPageSize);
  }
  return { accountName, beforeId, limit };
}

/** @param {SessionErrorEntry} entry */
function sessionErrorRow({ id, occurredAt, operation, method, reason, rpcCode, retryAt, chatId, stage }) {
  if (!isPositiveId(id) || !isTimestamp(occurredAt) || (retryAt && !isTimestamp(retryAt))) {
    throw TelegramError.invalidResponse(telegramMessages.invalidErrorPage);
  }
  /** @type {SessionErrorEntry} */
  const row = { id, occurredAt, operation, method, reason, retryAt };
  if (rpcCode !== undefined) row.rpcCode = rpcCode;
  if (isNegativeId(chatId)) row.chatId = chatId;
  if (stage && /^[a-z_]{1,40}$/.test(stage)) row.stage = stage;
  return row;
}

/** @param {WireOutput<'listSessionErrors'>} page */
export function sessionErrorPage({ entries, nextBeforeId }) {
  if (nextBeforeId && !isPositiveId(nextBeforeId)) throw TelegramError.invalidResponse(telegramMessages.invalidErrorPage);
  return { entries: entries.map(sessionErrorRow), nextBeforeId };
}
