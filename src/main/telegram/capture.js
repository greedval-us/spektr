import { captureFilters, captureLimits, membershipKinds } from '../../shared/config/capture.js';
import { isRulePriority } from '../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { readAccountName, readChatId, readTargetId } from './validation.js';

function requireValid(condition) {
  if (!condition) throw new TelegramError(telegramMessages.invalidField);
}

function validText(value, max) {
  return typeof value === 'string' && value.length <= max && value.isWellFormed() && !value.includes('\0');
}

export function membershipFilters({ search = '', kind = '', capture = '' }) {
  requireValid(validText(search, captureLimits.searchLength) &&
    (kind === '' || Object.values(membershipKinds).includes(kind)) &&
    (capture === '' || Object.values(captureFilters).includes(capture)));
  return { ...(search.trim() && { search: search.trim() }), ...(kind && { kind }), ...(capture && { capture }) };
}

function readSelection(input) {
  const accountName = readAccountName(input);
  const { userId, chatIds } = input;
  requireValid(isPositiveId(userId) && Array.isArray(chatIds) && chatIds.length > 0 &&
    chatIds.length <= captureLimits.maxChats && new Set(chatIds).size === chatIds.length);
  return { accountName, userId, chatIds: Array.from(chatIds, chatId => readChatId({ chatId })) };
}

function scenarioKey(input) {
  const id = readTargetId(input);
  requireValid(isPositiveId(input.version));
  return { id, version: input.version };
}

export function createCaptureActions({ unary }) {
  return {
    listCaptureScenarios: () => unary('listCaptureScenarios', {}),
    deleteCaptureScenario: input => unary('deleteCaptureScenario', scenarioKey(input)),
    getChatCapture: input => unary('getChatCapture', readSelection(input)),
    saveCaptureScenario({ id = '', version = '', name, collectionId, minPriority } = {}) {
      requireValid(validText(name, captureLimits.scenarioName) && name.trim() &&
        isPositiveId(collectionId) && isRulePriority(minPriority));
      if (id !== '') scenarioKey({ id, version });
      else requireValid(version === '');
      return unary('saveCaptureScenario', { id, version, name: name.trim(), collectionId, minPriority });
    },
    setChatCapture(input) {
      const selection = readSelection(input);
      const { paused, scenarioId, expectedScenarioVersion = '' } = input;
      requireValid((paused !== undefined || scenarioId !== undefined) && (paused === undefined || typeof paused === 'boolean') &&
        (scenarioId === undefined || scenarioId === '' || isPositiveId(scenarioId)));
      requireValid(scenarioId ? isPositiveId(expectedScenarioVersion) : expectedScenarioVersion === '');
      const { expected } = input;
      if (expected !== undefined) {
        requireValid(Array.isArray(expected) && expected.length === selection.chatIds.length);
        for (const [index, chatId] of selection.chatIds.entries()) {
          const state = expected[index];
          requireValid(state?.chatId === chatId && typeof state.paused === 'boolean' &&
            (state.scenarioId === '' || isPositiveId(state.scenarioId)));
        }
      }
      return unary('setChatCapture', { ...selection, paused, scenarioId, expectedScenarioVersion, expected });
    },
  };
}
