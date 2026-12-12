// @ts-check
/** @import { SessionsApi, CleanupProgress } from '../../shared/desktop.ts' */
/** @import { WireOutput, UnaryTransport } from './wire.ts' */
import { isCleanupStatus } from '../../shared/contracts/transport.js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { sessionErrorPage, sessionErrorQuery } from './session-errors.js';
import { field, readAccountName, readExpectedUserId } from './validation.js';

/** @param {WireOutput<'getSessionCleanup'>} progress @returns {CleanupProgress} */
function cleanupProgress(progress) {
  const { status } = progress;
  if (!isCleanupStatus(status)) {
    throw TelegramError.invalidResponse();
  }
  return { ...progress, status };
}

/** @param {UnaryTransport} transport @returns {SessionsApi} */
export function createSessionActions({ unary, activeChannel }) {
  /** @type {WeakMap<object, WireOutput<'listSessions'>>} */
  const snapshots = new WeakMap();
  return {
    async listSessions() {
      const channel = activeChannel();
      const previous = snapshots.get(channel);
      const page = await unary('listSessions', { knownVersion: previous?.version ?? '' }, channel);
      if (page.version && previous?.version === page.version) return { sessions: previous.sessions };
      if (page.version) snapshots.set(channel, page);
      else snapshots.delete(channel);
      return { sessions: page.sessions };
    },
    listSessionErrors: input => unary('listSessionErrors', sessionErrorQuery(input)).then(sessionErrorPage),
    previewSessionCleanup(input) {
      const accountName = readAccountName(input);
      const expectedUserId = readExpectedUserId(input);
      return unary('previewSessionCleanupChecked', { accountName, expectedUserId }, activeChannel(), REQUEST_TIMEOUT.cleanupPreviewMs)
        .then(plan => {
          if (plan.accountName !== accountName || plan.userId !== expectedUserId || !plan.previewId) {
            throw TelegramError.invalidResponse();
          }
          return plan;
        });
    },
    cleanSession: input => unary('cleanSession', {
      accountName: readAccountName(input), previewId: field(input?.previewId, TELEGRAM_LIMIT.cleanupIdBytes),
    }).then(cleanupProgress),
    getSessionCleanup: input => unary('getSessionCleanup', {
      accountName: readAccountName(input), expectedUserId: readExpectedUserId(input),
      jobId: input?.jobId ? field(input.jobId, TELEGRAM_LIMIT.cleanupIdBytes) : '',
    }).then(cleanupProgress),
    connectSession: input => unary('connectSession', { accountName: readAccountName(input) }),
    async deleteSession(input) {
      const accountName = readAccountName(input);
      const { expectedRevision } = input;
      if (!expectedRevision) throw new TelegramError(telegramMessages.updateSessionServer);
      if (typeof expectedRevision !== 'string') throw TelegramError.invalidInput(telegramMessages.invalidField);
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
