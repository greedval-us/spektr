// @ts-check
/** @import { TargetsApi } from '../../shared/desktop.ts' */
/** @import { UnaryTransport, WireInput } from './wire.ts' */
import { targetListStatus as targetStatus } from '../../shared/contracts/targets.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { membershipDetails, membershipPage } from './membership-replies.js';
import { membershipFilters } from './capture.js';
import { importTargets } from './import-targets.js';
import { readReference } from './target-requests.js';
import { readAccountName, readChatId, readExpectedUserId, readTargetId, targetPage } from './validation.js';

export { parseTargetLines } from './import-targets.js';

/** @param {UnaryTransport} transport @returns {TargetsApi} */
export function createTargetActions(transport) {
  const { unary } = transport;
  return {
    addTargets: text => importTargets(text, transport),
    retryTarget: input => unary('retryTarget', { id: readTargetId(input) }),
    deleteTarget(input) {
      if (input?.id !== undefined) {
        if (input.accountName !== undefined || input.chatId !== undefined || input.expectedUserId !== undefined) {
          throw TelegramError.invalidInput();
        }
        /** @type {WireInput<'deleteTarget'>} */
        const selection = { id: readTargetId(input) };
        if (input.expectedAccountName !== undefined) selection.expectedAccountName = input.expectedAccountName === ''
          ? '' : readAccountName({ accountName: input.expectedAccountName });
        if (input.expectedChatId !== undefined) selection.expectedChatId = input.expectedChatId === ''
          ? '' : readChatId({ chatId: input.expectedChatId });
        return unary('deleteTarget', selection);
      }
      if (input?.expectedAccountName !== undefined || input?.expectedChatId !== undefined) throw TelegramError.invalidInput();
      return unary('leaveMembershipChecked', {
        accountName: readAccountName(input), chatId: readChatId(input), expectedUserId: readExpectedUserId(input),
      });
    },
    listTargets(input) {
      const { search = '', status = '' } = input ?? {};
      if (typeof search !== 'string' || search.length > 256 || search.includes('\0') ||
          typeof status !== 'string' || (status && !Object.values(targetStatus).some(value => value === status && value !== targetStatus.removed))) {
        throw TelegramError.invalidInput();
      }
      const page = targetPage(input);
      if (!search.trim() && !status) return unary('listTargets', page);
      return unary('listTargets', { ...page, search: search.trim(), status }).then(result => {
        if (!result.filtersApplied) throw TelegramError.invalidResponse(telegramMessages.queueFilters);
        return result;
      });
    },
    listSessionTargets(input) {
      const accountName = readAccountName(input);
      const category = input?.category;
      if (category !== 'joined' && category !== 'waiting') throw TelegramError.invalidInput(telegramMessages.missingCategory);
      return unary('listSessionTargets', { accountName, category, ...targetPage(input) });
    },
    listSessionMemberships(input) {
      const accountName = readAccountName(input);
      const refresh = input?.refresh ?? false;
      if (typeof refresh !== 'boolean') throw TelegramError.invalidInput(telegramMessages.invalidRefresh);
      return unary('listSessionMemberships', { accountName, ...targetPage(input), refresh, ...membershipFilters(input) })
        .then(membershipPage);
    },
    getSessionMembership: input => unary('getSessionMembership', {
      accountName: readAccountName(input), chatId: readChatId(input),
    }).then(membershipDetails),
    addTarget: input => unary('addTarget', {
      reference: readReference(input?.reference), refreshMemberships: true,
    }),
  };
}
