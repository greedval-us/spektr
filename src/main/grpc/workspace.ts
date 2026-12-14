import type { MatchesApi, ReviewFilter } from '../../shared/desktop.ts';
import type { UnaryTransport } from './wire.ts';
import { isPositiveId } from '../../shared/config/telegram.js';
import { TelegramError } from './errors.js';

function valid(value: string, length: number) {
  return typeof value === 'string' && value.length <= length && !value.includes('\0') && value.isWellFormed();
}

function revision(value: string) { return value === '0' || isPositiveId(value); }

export function readReviewFilter(filter: ReviewFilter) {
  const { account, source, start, end, status, tag, favorites, grouping, thread } = filter;
  if (![account, source, start, end, status, tag, grouping, thread].every(field => valid(field, 120)) ||
    typeof favorites !== 'boolean') throw TelegramError.invalidInput();
  return { account, source, start, end, status, tag, favorites, grouping, thread };
}

type Actions = Pick<MatchesApi, 'saveReview' | 'previewRules' | 'getActivity' | 'setPreferences' | 'requestBackup'>;

export function workspaceActions({ unary }: UnaryTransport): Actions {
  return {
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
