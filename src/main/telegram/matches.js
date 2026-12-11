import { isRulePriority } from '../../shared/config/ruleCatalog.js';
import { matchKinds, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { readTargetId } from './validation.js';

export function matchViewRequest(input) {
  if (!Array.isArray(input?.ids) || input.ids.length > TELEGRAM_LIMIT.maxMatchViewIds) {
    throw new TelegramError(telegramMessages.invalidField);
  }
  return { ids: Array.from(new Set(input.ids.map(id => readTargetId({ id })))) };
}

export function matchPage(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TelegramError(telegramMessages.invalidField);
  const { search = '', kind = '', collection = '', minPriority = '', beforeId = '', limit = 0 } = input;
  for (const text of [search, collection]) {
    if (typeof text !== 'string' || !text.isWellFormed() || text.includes('\0')) throw new TelegramError(telegramMessages.invalidField);
  }
  if (kind !== '' && !Object.values(matchKinds).includes(kind)) throw new TelegramError(telegramMessages.invalidField);
  if (minPriority !== '' && (typeof minPriority !== 'string' || !/^(0|[1-9]\d{0,9})$/.test(minPriority)
      || !isRulePriority(Number(minPriority)))) throw new TelegramError(telegramMessages.invalidField);
  if (beforeId !== '') readTargetId({ id: beforeId });
  if (!Number.isInteger(limit) || limit < 0 || limit > TELEGRAM_LIMIT.maxPageSize) throw new TelegramError(telegramMessages.invalidPageSize);
  return { search, kind, collection, minPriority, beforeId, limit };
}

// Telegram uses some first path segments for actions, even when followed by a number.
// https://core.telegram.org/api/links
const specialPaths = new Set([
  'a', 'addemoji', 'addlist', 'addstickers', 'addstyle', 'addtheme', 'auction', 'auth', 'bg', 'boost',
  'c', 'call', 'confirmphone', 'contact', 'giftcode', 'invoice', 'iv', 'joinchat', 'k', 'login', 'm', 'msg',
  'newbot', 'nft', 'oauth', 'proxy', 's', 'setlanguage', 'share', 'socks', 'web', 'www', 'z',
]);
const postLink = /^https:\/\/t\.me\/(?:(?<username>[a-zA-Z][a-zA-Z0-9_]{0,31})|c\/[1-9]\d{0,18})\/[1-9]\d{0,18}(?:\?comment=[1-9]\d{0,18})?$/;

export async function openTelegramLink(url, openExternal) {
  const match = typeof url === 'string' && postLink.exec(url);
  if (!match || specialPaths.has(match.groups.username?.toLowerCase())) throw new TelegramError(telegramMessages.invalidPostLink);
  try {
    await openExternal(url);
  } catch {
    throw new TelegramError(telegramMessages.openLinkFailed);
  }
}
