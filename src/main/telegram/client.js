import grpc from '@grpc/grpc-js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { createLogin } from './login.js';
import { matchPage, matchViewRequest } from './matches.js';
import { createTargetActions } from './targets.js';
import { createCatalogActions } from './rule-catalog.js';
import { createTelegramTransport } from './transport.js';
import { field, readAccountName } from './validation.js';

export function createTelegramClient(store, { loginIdleMs = REQUEST_TIMEOUT.loginIdleMs } = {}) {
  let login;
  let loginError;

  function cancelLogin() {
    login?.cancel();
    loginError = undefined;
  }

  const transport = createTelegramTransport(store, cancelLogin);
  const { state, configure, restore, reset, refreshEndpoint, activeChannel, unary } = transport;

  return {
    state, configure, restore, reset, refreshEndpoint, cancelLogin,
    ...createTargetActions(transport),
    ...createCatalogActions(unary),
    listMatches: input => unary('listMatches', matchPage(input)),
    getMatchUnreadCount: () => unary('getMatchUnreadCount', {}),
    markMatchesViewed: input => unary('markMatchesViewed', matchViewRequest(input)),
    listSessions: () => unary('listSessions', {}),
    probe: () => unary('listSessions', {}, activeChannel(), REQUEST_TIMEOUT.probeMs),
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
    startLogin(input) {
      const current = activeChannel();
      const start = {
        accountName: readAccountName(input), phoneNumber: field(input?.phoneNumber, TELEGRAM_LIMIT.phoneNumberBytes),
      };
      if (login) throw new TelegramError(telegramMessages.loginActive);
      loginError = undefined;
      const stream = current.client.createSession(current.metadata, { deadline: Date.now() + REQUEST_TIMEOUT.loginStreamMs });
      login = createLogin(stream, loginIdleMs, error => {
        loginError = error;
        login = undefined;
      });
      return login.start(start);
    },
    answerLogin(input) {
      activeChannel();
      if (!login) throw loginError ?? new TelegramError(telegramMessages.restartLogin);
      return login.answer(field(input?.value, TELEGRAM_LIMIT.loginAnswerBytes));
    },
  };
}
