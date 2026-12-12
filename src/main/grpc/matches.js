import { isPublicUsername } from '../../shared/contracts/telegram.js';
import { createDirectoryReader } from './directory-reader.js';
import { parseMatchPage } from '../../shared/contracts/matches.js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { readTargetId } from './validation.js';

export function matchViewRequest(input) {
  if (!Array.isArray(input?.ids) || input.ids.length > TELEGRAM_LIMIT.maxMatchViewIds) {
    throw new TelegramError(telegramMessages.invalidField);
  }
  return { ids: Array.from(new Set(input.ids.map(id => readTargetId({ id })))) };
}

export function matchPage(input) {
  const { value, error } = parseMatchPage(input);
  if (error) throw TelegramError.invalidInput(telegramMessages[error]);
  return value;
}

export function createMatchReader(transport) {
  const read = createDirectoryReader('listMatches', transport);
  return async input => {
    const { collectionsVersion, ...page } = await read(matchPage(input));
    return page;
  };
}

const postLink = /^https:\/\/t\.me\/(?:(?<username>[^/]+)|c\/[1-9]\d{0,18})\/[1-9]\d{0,18}(?:\?comment=[1-9]\d{0,18})?$/;

export async function openTelegramLink(url, openExternal) {
  const match = typeof url === 'string' && postLink.exec(url);
  if (!match || (match.groups.username && !isPublicUsername(match.groups.username))) throw new TelegramError(telegramMessages.invalidPostLink);
  try {
    await openExternal(url);
  } catch {
    throw new TelegramError(telegramMessages.openLinkFailed);
  }
}
