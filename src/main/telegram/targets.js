import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { membershipFilters } from './capture.js';
import { importTargets } from './import-targets.js';
import { readReference } from './target-requests.js';
import { readAccountName, readChatId, readExpectedUserId, readTargetId, targetPage } from './validation.js';

export { parseTargetLines } from './import-targets.js';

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
