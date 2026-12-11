import grpc from '@grpc/grpc-js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { telegramMessages } from '../resources/telegram.js';
import { rpcError, TelegramError } from './errors.js';
import { membershipFilters } from './capture.js';
import { readAccountName, readChatId, readTargetId, targetPage } from './validation.js';

function readReference(reference) {
  if (typeof reference !== 'string' || !reference.length || reference.length > TELEGRAM_LIMIT.targetReferenceCodeUnits) {
    throw rpcError(grpc.status.INVALID_ARGUMENT);
  }
  return reference;
}

export function parseTargetLines(text) {
  let duplicates = 0;
  const lines = new Map();
  for (const [index, raw] of text.split(/\r\n|[\r\n]/).entries()) {
    const reference = raw.trim();
    if (!reference) continue;
    if (lines.has(reference)) duplicates++;
    else lines.set(reference, index + 1);
  }
  return { lines, duplicates };
}

export function createTargetActions({ unary, activeChannel, isCurrent }) {
  async function addTargets(text) {
    if (typeof text !== 'string') throw new TelegramError(telegramMessages.missingTargets);
    const { lines, duplicates } = parseTargetLines(text);
    const result = { accepted: 0, duplicates, failures: [], remaining: [], interrupted: '' };
    const acceptedIds = new Set();
    let current;
    for (const [reference, line] of lines) {
      if (result.interrupted) {
        result.remaining.push(reference);
        continue;
      }
      try {
        current ??= activeChannel();
        const target = await unary('addTarget', { reference: readReference(reference), refreshMemberships: acceptedIds.size === 0 }, current);
        if (acceptedIds.has(target.id)) result.duplicates++;
        else acceptedIds.add(target.id);
      } catch (error) {
        result.remaining.push(reference);
        if (current && !isCurrent(current)) {
          result.interrupted = rpcError(grpc.status.CANCELLED).message;
        } else if (error instanceof TelegramError && error.code === grpc.status.INVALID_ARGUMENT) {
          result.failures.push({ line, reference, message: telegramMessages.invalidReference });
        } else {
          result.interrupted = error instanceof TelegramError ? error.message : telegramMessages.importFailed;
        }
      }
    }
    result.accepted = acceptedIds.size;
    return result;
  }

  return {
    addTargets,
    retryTarget: input => unary('retryTarget', { id: readTargetId(input) }),
    deleteTarget(input) {
      if (input?.id !== undefined) {
        if (input.accountName !== undefined || input.chatId !== undefined) throw new TelegramError(telegramMessages.invalidField);
        const selection = { id: readTargetId(input) };
        if (input.expectedAccountName !== undefined) selection.expectedAccountName = input.expectedAccountName === ''
          ? '' : readAccountName({ accountName: input.expectedAccountName });
        if (input.expectedChatId !== undefined) selection.expectedChatId = readChatId({ chatId: input.expectedChatId });
        return unary('deleteTarget', selection);
      }
      if (input?.expectedAccountName !== undefined || input?.expectedChatId !== undefined) throw new TelegramError(telegramMessages.invalidField);
      return unary('deleteTarget', { membership: { accountName: readAccountName(input), chatId: readChatId(input) } });
    },
    listTargets: input => unary('listTargets', targetPage(input)),
    listSessionTargets(input) {
      const accountName = readAccountName(input);
      const category = input?.category;
      if (category !== 'joined' && category !== 'waiting') throw new TelegramError(telegramMessages.missingCategory);
      return unary('listSessionTargets', { accountName, category, ...targetPage(input) });
    },
    listSessionMemberships(input) {
      const accountName = readAccountName(input);
      const refresh = input?.refresh ?? false;
      if (typeof refresh !== 'boolean') throw new TelegramError(telegramMessages.invalidRefresh);
      return unary('listSessionMemberships', { accountName, ...targetPage(input), refresh, ...membershipFilters(input) });
    },
    getSessionMembership: input => unary('getSessionMembership', {
      accountName: readAccountName(input), chatId: readChatId(input),
    }),
    addTarget: input => unary('addTarget', {
      reference: readReference(input?.reference), refreshMemberships: true,
    }),
  };
}
