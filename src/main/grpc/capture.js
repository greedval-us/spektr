// @ts-check
/** @import { CaptureApi, Selection, Identity, MembershipQuery } from '../../shared/desktop.ts' */
/** @import { UnaryTransport } from './wire.ts' */
import { captureMemberships } from './membership-replies.js';
import { captureFilters, captureLimits, membershipKinds, unavailableFilters } from '../../shared/config/capture.js';
import { isRulePriority } from '../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../shared/config/telegram.js';
import { TelegramError } from './errors.js';
import { readAccountName, readChatId, readTargetId } from './validation.js';

/** @param {unknown} condition @returns {asserts condition} */
function requireValid(condition) {
  if (!condition) throw TelegramError.invalidInput();
}

/** @param {unknown} value @param {number} max @returns {value is string} */
function validText(value, max) {
  return typeof value === 'string' && value.length <= max && value.isWellFormed() && !value.includes('\0');
}

/** @param {MembershipQuery} input */
export function membershipFilters({ search = '', kind = '', capture = '' }) {
  requireValid(validText(search, captureLimits.searchLength) &&
    (kind === '' || Object.values(membershipKinds).includes(kind)) &&
    (capture === '' || Object.values(captureFilters).includes(capture)));
  return { ...(search.trim() && { search: search.trim() }), ...(kind && { kind }), ...(capture && { capture }) };
}

/** @param {Selection} input */
function readSelection(input) {
  const accountName = readAccountName(input);
  const { userId, chatIds } = input;
  requireValid(isPositiveId(userId) && Array.isArray(chatIds) && chatIds.length > 0 &&
    chatIds.length <= captureLimits.maxChats && new Set(chatIds).size === chatIds.length);
  return { accountName, userId, chatIds: Array.from(chatIds, chatId => readChatId({ chatId })) };
}

/** @param {Identity} input */
function scenarioKey(input) {
  const id = readTargetId(input);
  requireValid(isPositiveId(input.version));
  return { id, version: input.version };
}

/** @param {Selection} selection @param {import('../../shared/desktop.ts').CaptureChange['expected']} expected */
function checkSnapshot(selection, expected) {
  if (expected === undefined) return;
  requireValid(Array.isArray(expected) && expected.length === selection.chatIds.length);
  for (const [index, chatId] of selection.chatIds.entries()) {
    const state = expected[index];
    requireValid(state?.chatId === chatId && typeof state.paused === 'boolean' &&
      (state.scenarioId === '' || isPositiveId(state.scenarioId)));
  }
}

/** @param {import('../../shared/desktop.ts').CaptureChange} input */
function captureChangeRequest(input) {
  const selection = readSelection(input);
  const { paused, scenarioId, expectedScenarioVersion = '', expected } = input;
  requireValid(paused !== undefined || scenarioId !== undefined);
  requireValid(paused === undefined || typeof paused === 'boolean');
  requireValid(scenarioId === undefined || scenarioId === '' || isPositiveId(scenarioId));
  requireValid(scenarioId ? isPositiveId(expectedScenarioVersion) : expectedScenarioVersion === '');
  checkSnapshot(selection, expected);
  return {
    ...selection, expectedScenarioVersion, ...(paused !== undefined && { paused }),
    ...(scenarioId !== undefined && { scenarioId }), ...(expected && { expected }),
  };
}

/** @param {string} action @param {string} revision */
function validateSourceAction(action, revision) {
  if (action === 'access_check' || action === 'reassign') {
    requireValid(typeof revision === 'string' && revision.length <= 39);
    const parts = revision.split(':');
    requireValid(parts.length === 2 && isPositiveId(parts[0]) &&
      (isPositiveId(parts[1]) || (parts[1] === '0' && action === 'access_check')));
    return;
  }
  requireValid((revision === '0' || isPositiveId(revision)) &&
    ['all', 'off', 'messages', 'comments', 'edits_on', 'edits_off', 'check', 'retry'].includes(action));
}

/** @param {UnaryTransport} transport @returns {CaptureApi} */
export function createCaptureActions({ unary }) {
  return {
    listCaptureScenarios: () => unary('listCaptureScenarios', { supportsPaging: true }),
    deleteCaptureScenario: input => unary('deleteCaptureScenario', scenarioKey(input)),
    listMonitoring(input) {
      requireValid(validText(input?.search, 120) && Number.isSafeInteger(input.offset) && input.offset >= 0 && input.offset <= 0xffffffff);
      const { search, offset, unavailableFilter } = input;
      requireValid(unavailableFilter === undefined || unavailableFilters.includes(unavailableFilter));
      return unary('listMonitoring', { search, offset, ...(unavailableFilter && { unavailableFilter }) });
    },
    listDeferredReplies(input) {
      const accountName = readAccountName(input);
      const chatId = readChatId(input);
      const { userId, afterId } = input;
      requireValid(isPositiveId(userId) && Number.isInteger(afterId) && afterId >= 0 && afterId <= 0x7fffffff);
      return unary('listDeferredReplies', { accountName, chatId, userId, afterId });
    },
    controlSource(input) {
      const accountName = readAccountName(input);
      const chatId = readChatId(input);
      const { userId, revision, action } = input;
      requireValid(isPositiveId(userId));
      validateSourceAction(action, revision);
      return unary('controlSource', { accountName, chatId, userId, revision, action });
    },
    getChatCapture: input => unary('getChatCapture', readSelection(input)).then(captureMemberships),
    saveCaptureScenario(input) {
      requireValid(input);
      const { id = '', version = '', name, collectionId, minPriority } = input;
      requireValid(validText(name, captureLimits.scenarioName) && name.trim() &&
        isPositiveId(collectionId) && isRulePriority(minPriority));
      if (id !== '') scenarioKey({ id, version });
      else requireValid(version === '');
      return unary('saveCaptureScenario', { id, version, name: name.trim(), collectionId, minPriority });
    },
    setChatCapture(input) {
      return unary('setChatCapture', captureChangeRequest(input));
    },
  };
}
