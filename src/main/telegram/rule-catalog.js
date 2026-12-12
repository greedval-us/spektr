import { isRulePriority, ruleLimits } from '../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { importRuleRequests } from './import-rules.js';
import { readTargetId } from './validation.js';

function requireValid(condition) {
  if (!condition) throw new TelegramError(telegramMessages.invalidField);
}

function optionalId(id) {
  return id === undefined || id === '' ? '' : readTargetId({ id });
}

function existingItem(input) {
  const id = readTargetId(input);
  if (!input.version) throw new TelegramError(telegramMessages.updateCatalogServer);
  requireValid(isPositiveId(input.version));
  return { id, version: input.version };
}

function saveIdentity(id, version) {
  if (id !== undefined && id !== '') return existingItem({ id, version });
  requireValid(version === undefined || version === '');
  return { id: '' };
}

function ruleKind(kind) {
  requireValid(kind === 'phrase' || kind === 'sender');
  return kind;
}

// Validate before protobuf encoding, which otherwise coerces strings and truncates numbers.
function ruleRequest({ id, version, kind, value, priority, comment = '', collectionId } = {}) {
  requireValid(typeof value === 'string' && typeof comment === 'string');
  requireValid(kind === 'sender' ? isPositiveId(value) : value.trim().length > 0);
  requireValid(isRulePriority(priority));
  return { ...saveIdentity(id, version), kind: ruleKind(kind), value, priority, comment, collectionId: optionalId(collectionId) };
}

export function createCatalogActions({ unary, activeChannel }) {
  const directories = new WeakMap();
  return {
    async listRules({ offset = 0, limit, collectionId } = {}) {
      requireValid(Number.isInteger(offset) && offset >= 0 && offset <= ruleLimits.maxOffset);
      requireValid(limit === undefined || (Number.isInteger(limit) && limit > 0 && limit <= ruleLimits.maxPageSize));
      const request = { offset, limit, collectionId: optionalId(collectionId) };
      const channel = activeChannel();
      // A concurrent response may replace the cache while this call is in flight.
      const previous = directories.get(channel);
      const page = await unary('listRules', { ...request, knownCollectionsVersion: previous?.version ?? '' }, channel);
      const version = page.collectionsVersion;
      if (!version) {
        directories.delete(channel);
        return page;
      }
      if (previous?.version === version) return { ...page, collections: previous.collections };
      directories.set(channel, { version, collections: page.collections });
      return page;
    },
    saveRule(input) {
      return unary('saveRule', ruleRequest(input));
    },
    async importRules({ rules, collectionId } = {}) {
      requireValid(Array.isArray(rules) && rules.length > 0 && rules.length <= ruleLimits.maxImportEntries);
      const requests = rules.map(({ kind, value, priority, comment }) =>
        ruleRequest({ kind, value, priority, comment, collectionId }));
      const current = activeChannel();
      return importRuleRequests(requests, (method, payload) => unary(method, payload, current));
    },
    deleteRule(input) {
      return unary('deleteRule', { ...existingItem(input), kind: ruleKind(input.kind) });
    },
    saveCollection({ id, name, version } = {}) {
      requireValid(typeof name === 'string' && name.trim());
      return unary('saveCollection', { ...saveIdentity(id, version), name });
    },
    deleteCollection(input) {
      return unary('deleteCollection', existingItem(input));
    },
  };
}
