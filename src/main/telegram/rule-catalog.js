import { ruleLimits } from '../../shared/config/ruleCatalog.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { readTargetId } from './validation.js';

function requireValid(condition) {
  if (!condition) throw new TelegramError(telegramMessages.invalidField);
}

function optionalId(id) {
  return id === undefined || id === '' ? '' : readTargetId({ id });
}

function ruleKind(kind) {
  requireValid(kind === 'phrase' || kind === 'sender');
  return kind;
}

// Validate before protobuf encoding, which otherwise coerces strings and truncates numbers.
export function createCatalogActions(unary) {
  return {
    listRules({ offset = 0, limit, collectionId } = {}) {
      requireValid(Number.isInteger(offset) && offset >= 0 && offset <= ruleLimits.maxOffset);
      requireValid(limit === undefined || (Number.isInteger(limit) && limit > 0 && limit <= ruleLimits.maxPageSize));
      return unary('listRules', { offset, limit, collectionId: optionalId(collectionId) });
    },
    saveRule({ id, kind, value, priority, comment = '', collectionId } = {}) {
      requireValid(typeof value === 'string' && typeof comment === 'string');
      requireValid(Number.isInteger(priority) && priority >= 0 && priority <= ruleLimits.maxPriority);
      return unary('saveRule', { id: optionalId(id), kind: ruleKind(kind), value, priority, comment,
        collectionId: optionalId(collectionId) });
    },
    deleteRule(input) {
      return unary('deleteRule', { id: readTargetId(input), kind: ruleKind(input.kind) });
    },
    saveCollection({ id, name } = {}) {
      requireValid(typeof name === 'string' && name.trim());
      return unary('saveCollection', { id: optionalId(id), name });
    },
    deleteCollection(input) {
      return unary('deleteCollection', { id: readTargetId(input) });
    },
  };
}
