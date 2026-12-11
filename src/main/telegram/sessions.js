import grpc from '@grpc/grpc-js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { sessionErrorPage, sessionErrorQuery } from './session-errors.js';
import { field, readAccountName } from './validation.js';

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
      try {
        return await unary('deleteSession', { accountName: readAccountName(input) });
      } catch (error) {
        if (error.code === grpc.status.FAILED_PRECONDITION) throw new TelegramError(telegramMessages.cannotDeleteSession);
        throw error;
      }
    },
    setParticipation(input) {
      if (typeof input?.enabled !== 'boolean') throw new TelegramError(telegramMessages.missingParticipation);
      return unary('setParticipation', { accountName: readAccountName(input), enabled: input.enabled });
    },
  };
}
