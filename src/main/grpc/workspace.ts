import type { MatchesApi, ReviewFilter } from '../../shared/desktop.ts';
import type { UnaryTransport } from './wire.ts';
import { isNegativeId, isPositiveId } from '../../shared/config/telegram.js';
import { TelegramError } from './errors.js';

function valid(value: string, length: number) {
  return typeof value === 'string' && value.length <= length && !value.includes('\0') && value.isWellFormed();
}

function revision(value: string) { return value === '0' || isPositiveId(value); }

export function readReviewFilter(filter: ReviewFilter) {
  const { account, source, start, end, status, tag, favorites, grouping, thread, senderId = '' } = filter;
  if (senderId !== '' && !isPositiveId(senderId) && !isNegativeId(senderId)) throw TelegramError.invalidInput();
  if (![account, source, start, end, status, tag, grouping, thread].every(field => valid(field, 120)) ||
    typeof favorites !== 'boolean') throw TelegramError.invalidInput();
  return { account, source, start, end, status, tag, favorites, grouping, thread, senderId };
}

type Actions = Pick<MatchesApi, 'readConversation' | 'resolveMatchLink' | 'readAvatar' | 'readAttachment' |
  'saveReview' | 'previewRules' | 'getActivity' | 'setPreferences' | 'requestBackup'>;

export function workspaceActions({ unary }: UnaryTransport): Actions {
  return {
    async resolveMatchLink(input) {
      if (!input || !isPositiveId(input.id) || (input.kind !== 'post' && input.kind !== 'comment')) {
        throw TelegramError.invalidInput();
      }
      const { id, kind } = input;
      const { url } = await unary('resolveMatchLink', { id, kind }, undefined, 30000);
      if (!url || url.includes('?comment=') !== (kind === 'comment')) throw TelegramError.invalidResponse();
      return { url };
    },
    readConversation(input) {
      if (!input || !isPositiveId(input.id) || !Number.isInteger(input.cursor) || input.cursor < 0 ||
          input.cursor > 2147483647 || typeof input.newer !== 'boolean' || typeof input.wholeChat !== 'boolean') {
        throw TelegramError.invalidInput();
      }
      return unary('readConversation', input, undefined, 30000);
    },
    readAvatar(input) {
      if (!input || !isPositiveId(input.id) || typeof input.key !== 'string' ||
          !/^-?\d{1,20}\/-?\d{1,20}$/.test(input.key)) throw TelegramError.invalidInput();
      return unary('readAvatar', { id: input.id, key: input.key }, undefined, 30000);
    },
    readAttachment(input) {
      if (!input || !isPositiveId(input.id) || !Number.isInteger(input.messageId) || input.messageId <= 0 ||
          input.messageId > 2147483647 || typeof input.photo !== 'boolean') throw TelegramError.invalidInput();
      return unary('readAttachment', input, undefined, 60000);
    },
    saveReview(input) {
      if (!input || !isPositiveId(input.id) || !revision(input.revision) || typeof input.favorite !== 'boolean' ||
          !valid(input.note, 2000) || !valid(input.tag, 80) ||
          !['new', 'working', 'done', 'rejected'].includes(input.status)) throw TelegramError.invalidInput();
      return unary('saveReview', input);
    },
    previewRules(input) {
      if (!input || !valid(input.text, 8192) || (input.senderId !== '' && !isPositiveId(input.senderId)) ||
          (input.scenarioId !== '' && !isPositiveId(input.scenarioId))) throw TelegramError.invalidInput();
      return unary('previewRules', input);
    },
    getActivity: () => unary('getActivity', {}),
    setPreferences(input) {
      if (!input || !revision(input.revision) || (input.senderId !== '' && !isPositiveId(input.senderId)) ||
          ![input.alerts, input.errors, input.commentsOnly].every(flag => typeof flag === 'boolean') ||
          !Number.isInteger(input.priority) || input.priority < 0 || input.priority > 2147483647 ||
          ![input.startHour, input.endHour].every(hour => Number.isInteger(hour) && hour >= 0 && hour <= 23)) {
        throw TelegramError.invalidInput();
      }
      return unary('setPreferences', input);
    },
    requestBackup: () => unary('requestBackup', {}),
  };
}
