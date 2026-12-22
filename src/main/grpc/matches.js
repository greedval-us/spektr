// @ts-check
/** @import { MatchesApi, MatchPageQuery } from '../../shared/desktop.ts' */
/** @import { UnaryTransport, WireInput } from './wire.ts' */
import { readReviewFilter } from './workspace.ts';
import { isPublicUsername } from '../../shared/contracts/telegram.js';
import { createDirectoryReader } from './directory-reader.js';
import { parseMatchPage } from '../../shared/contracts/matches.js';
import { MAX_TARGET_ID, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { encodeRequest } from './protocol.js';
import { readTargetId } from './validation.js';

/** @param {Parameters<MatchesApi['markMatchesViewed']>[0]} input @returns {WireInput<'markMatchesViewed'>} */
export function matchViewRequest(input) {
  if (!Array.isArray(input?.ids) || input.ids.length > TELEGRAM_LIMIT.maxMatchViewIds) {
    throw TelegramError.invalidInput();
  }
  return { ids: Array.from(new Set(input.ids.map(id => readTargetId({ id })))) };
}

/** @param {MatchPageQuery} [input] @returns {WireInput<'listMatches'>} */
export function matchPage(input) {
  const { value, error } = parseMatchPage(input);
  if (!value) throw TelegramError.invalidInput(error === 'invalidPageSize' ? telegramMessages.invalidPageSize : telegramMessages.invalidField);
  if (input?.knownCollectionsVersion !== undefined && typeof input.knownCollectionsVersion !== 'string') {
    throw TelegramError.invalidInput();
  }
  // Older servers must never apply a bulk read to an unfiltered feed.
  value.collection = value.collections?.[0] ?? value.collection;
  // Reserve space for the next int64 ID even if the first request omitted beforeId.
  if (!value.beforeId && (value.search || value.collection)) {
    encodeRequest('listMatches', { ...value, beforeId: String(MAX_TARGET_ID) });
  }
  return input?.review ? { ...value, review: readReviewFilter(input.review) } : value;
}

/** @param {Pick<UnaryTransport, 'activeChannel' | 'unary'>} transport @returns {MatchesApi['listMatches']} */
export function createMatchReader(transport) {
  const read = createDirectoryReader('listMatches', transport);
  return async input => {
    const current = input?.knownCollectionsVersion;
    const result = await read(matchPage(input), current);
    if (current !== undefined || result.collections === null) return result;
    const { collectionsVersion, ...page } = result;
    return page;
  };
}

const postLink = /^https:\/\/t\.me\/(?:(?<username>[^/]+)|c\/[1-9]\d{0,18})\/[1-9]\d{0,18}(?:\?comment=[1-9]\d{0,18})?$/;

/** @param {string} url @param {(url: string) => Promise<void>} openExternal */
export async function openTelegramLink(url, openExternal) {
  const match = typeof url === 'string' && postLink.exec(url);
  if (!match || (match.groups?.username && !isPublicUsername(match.groups.username))) {
    throw TelegramError.invalidInput(telegramMessages.invalidPostLink);
  }
  try {
    await openExternal(url);
  } catch {
    throw new TelegramError(telegramMessages.openLinkFailed);
  }
}
