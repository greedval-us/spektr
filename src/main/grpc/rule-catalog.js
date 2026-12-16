// @ts-check
/** @import { RulesApi, RuleInput } from '../../shared/desktop.ts' */
/** @import { UnaryTransport, WireInput } from './wire.ts' */
import { isCatalogText, canonicalName } from '../../shared/contracts/text.js';
import { isCollectionNameSizeValid } from '../../shared/contracts/limits.js';
import { isRulePriority, ruleLimits } from '../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { createDirectoryReader } from './directory-reader.js';
import { importRuleRequests } from './import-rules.js';
import { readTargetId } from './validation.js';

/** @param {unknown} condition @returns {asserts condition} */
function requireValid(condition) {
  if (!condition) throw TelegramError.invalidInput(telegramMessages.invalidField);
}

/** @param {string} [id] */
function optionalId(id) {
  return id === undefined || id === '' ? '' : readTargetId({ id });
}

/** @param {{ id: string, version?: string | undefined }} input */
function existingItem(input) {
  const id = readTargetId(input);
  if (!input.version) throw new TelegramError(telegramMessages.updateCatalogServer);
  requireValid(isPositiveId(input.version));
  return { id, version: input.version };
}

/** @param {string} [id] @param {string} [version] */
function saveIdentity(id, version) {
  if (id !== undefined && id !== '') return existingItem({ id, version });
  requireValid(version === undefined || version === '');
  return { id: '' };
}

/** @param {unknown} kind @returns {RuleInput['kind']} */
function ruleKind(kind) {
  requireValid(kind === 'phrase' || kind === 'sender');
  return kind;
}

// Validate before protobuf encoding, which otherwise coerces strings and truncates numbers.
/** @param {WireInput<'saveRule'>} [input] */
function ruleRequest({ id, version, kind, value, priority, comment = '', collectionId } = {}) {
  requireValid(isCatalogText(value) && isCatalogText(comment));
  if (kind === 'phrase') value = canonicalName(value);
  requireValid(kind === 'sender' ? isPositiveId(value) : value.trim().length > 0);
  requireValid(typeof priority === 'number' && isRulePriority(priority));
  return { ...saveIdentity(id, version), kind: ruleKind(kind), value, priority, comment, collectionId: optionalId(collectionId) };
}

/** @param {UnaryTransport} transport @returns {Omit<RulesApi, 'getDictionary' | 'saveDictionaryEntry' | 'dictionarySnapshot'>} */
export function createCatalogActions({ unary, activeChannel }) {
  const readRules = createDirectoryReader('listRules', { activeChannel, unary });
  return {
    listPriorities({ offset }) {
      requireValid(Number.isInteger(offset) && offset >= 0 && offset <= 0xffffffff);
      return unary('listPriorities', { offset });
    },
    async listRules({ offset = 0, limit, collectionId, cursor, knownCollectionsVersion } = {}) {
      requireValid(Number.isInteger(offset) && offset >= 0 && offset <= ruleLimits.maxOffset);
      requireValid(limit === undefined || (Number.isInteger(limit) && limit > 0 && limit <= ruleLimits.maxPageSize));
      requireValid(cursor === undefined || typeof cursor === 'string');
      requireValid(knownCollectionsVersion === undefined || typeof knownCollectionsVersion === 'string');
      return readRules({ offset, collectionId: optionalId(collectionId),
        ...(limit !== undefined && { limit }), ...(cursor !== undefined && { cursor }) }, knownCollectionsVersion);
    },
    saveRule(input) {
      return unary('saveRule', ruleRequest(input));
    },
    async importRules(input) {
      requireValid(input);
      const { rules, collectionId } = input;
      requireValid(Array.isArray(rules) && rules.length > 0 && rules.length <= ruleLimits.maxImportEntries);
      const collection = optionalId(collectionId);
      const requests = rules.map(({ kind, value, priority, comment = '' }) =>
        ruleRequest({ kind, value, priority, comment, collectionId: collection }));
      const current = activeChannel();
      return importRuleRequests(requests, (method, payload) => unary(method, payload, current));
    },
    deleteRule(input) {
      return unary('deleteRule', { ...existingItem(input), kind: ruleKind(input.kind) });
    },
    async saveCollection(input) {
      requireValid(input);
      const { id, name, version } = input;
      requireValid(isCatalogText(name) && name.trim());
      if (!isCollectionNameSizeValid(name)) {
        throw TelegramError.invalidInput(telegramMessages.collectionTooLarge(ruleLimits.maxCollectionNameBytes));
      }
      return unary('saveCollection', { ...saveIdentity(id, version), name: canonicalName(name) });
    },
    deleteCollection(input) {
      return unary('deleteCollection', existingItem(input));
    },
  };
}
