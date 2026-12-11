import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { createLogin } from './login.js';
import { createSessionActions } from './sessions.js';
import { matchPage, matchViewRequest } from './matches.js';
import { createTargetActions } from './targets.js';
import { createCatalogActions } from './rule-catalog.js';
import { createCaptureActions } from './capture.js';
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
    ...createSessionActions(transport),
    ...createTargetActions(transport),
    ...createCatalogActions(transport),
    ...createCaptureActions(transport),
    listMatches: input => unary('listMatches', matchPage(input)),
    getMatchUnreadCount: () => unary('getMatchUnreadCount', {}),
    markMatchesViewed: input => unary('markMatchesViewed', matchViewRequest(input)),
    probe: () => unary('listSessions', {}, activeChannel(), REQUEST_TIMEOUT.probeMs),
    startLogin(input) {
      const current = activeChannel();
      const start = {
        accountName: readAccountName(input), phoneNumber: field(input?.phoneNumber, TELEGRAM_LIMIT.phoneNumberBytes),
      };
      if (login) throw new TelegramError(telegramMessages.loginActive);
      loginError = undefined;
      const stream = current.openLoginStream();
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
