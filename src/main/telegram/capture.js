import { captureLimits } from '../../shared/config/capture.js';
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
    ['', 'group', 'channel'].includes(kind) && ['', 'default', 'paused', 'scenario'].includes(capture));
  return { ...(search.trim() && { search: search.trim() }), ...(kind && { kind }), ...(capture && { capture }) };
}

export function createCaptureActions({ unary }) {
  return {
    listCaptureScenarios: () => unary('listCaptureScenarios', {}),
    deleteCaptureScenario: input => unary('deleteCaptureScenario', { id: readTargetId(input) }),
    saveCaptureScenario({ id = '', name, collectionId, minPriority } = {}) {
      requireValid((id === '' || isPositiveId(id)) && validText(name, captureLimits.scenarioName) &&
        name.trim() && isPositiveId(collectionId) && isRulePriority(minPriority));
      return unary('saveCaptureScenario', { id, name: name.trim(), collectionId, minPriority });
    },
    setChatCapture(input) {
      const accountName = readAccountName(input);
      const { userId, chatIds, paused, scenarioId } = input;
      requireValid(isPositiveId(userId) && Array.isArray(chatIds) && chatIds.length > 0 &&
        chatIds.length <= captureLimits.maxChats && new Set(chatIds).size === chatIds.length &&
        (paused !== undefined || scenarioId !== undefined) && (paused === undefined || typeof paused === 'boolean') &&
        (scenarioId === undefined || scenarioId === '' || isPositiveId(scenarioId)));
      return unary('setChatCapture', { accountName, userId, chatIds: chatIds.map(chatId => readChatId({ chatId })), paused, scenarioId });
    },
  };
}
