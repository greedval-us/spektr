import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { sessionErrorPage, sessionErrorQuery } from './session-errors.js';
import { field, readAccountName, readExpectedUserId } from './validation.js';

export function createSessionActions({ unary, activeChannel }) {
  return {
    listSessions: () => unary('listSessions', {}),
    listSessionErrors: input => unary('listSessionErrors', sessionErrorQuery(input)).then(sessionErrorPage),
    previewSessionCleanup: input => unary('previewSessionCleanup',
      { accountName: readAccountName(input) }, activeChannel(), REQUEST_TIMEOUT.cleanupPreviewMs),
    cleanSession: input => unary('cleanSession', {
      accountName: readAccountName(input), previewId: field(input?.previewId, TELEGRAM_LIMIT.cleanupIdBytes),
    }),
    getSessionCleanup: input => unary('getSessionCleanup', {
      accountName: readAccountName(input), jobId: input?.jobId ? field(input.jobId, TELEGRAM_LIMIT.cleanupIdBytes) : '',
    }),
    connectSession: input => unary('connectSession', { accountName: readAccountName(input) }),
    async deleteSession(input) {
      const accountName = readAccountName(input);
      const { expectedRevision } = input;
      if (!expectedRevision) throw new TelegramError(telegramMessages.updateSessionServer);
      if (typeof expectedRevision !== 'string') throw new TelegramError(telegramMessages.invalidField);
      // An older server would silently ignore a new field on DeleteSession.
      return unary('deleteSessionChecked', { accountName, expectedRevision });
    },
    setParticipation(input) {
      if (typeof input?.enabled !== 'boolean') throw TelegramError.invalidInput(telegramMessages.missingParticipation);
      return unary('setParticipationChecked', {
        accountName: readAccountName(input), expectedUserId: readExpectedUserId(input), enabled: input.enabled,
      });
    },
  };
}
