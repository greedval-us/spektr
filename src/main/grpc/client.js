// @ts-check
/** @import { Endpoint, TelegramCalls } from '../../shared/desktop.ts' */
/** @import { Profile, Transport } from '../connection/ports.ts' */
/** @import { UnaryTransport } from './wire.ts' */
/** @import { LoginStream } from './login.js' */
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { createLogin } from './login.js';
import { createSessionActions } from './sessions.js';
import { workspaceActions } from './workspace.ts';
import { dictionaryActions } from './dictionary.ts';
import { createMatchReader, matchPage, matchViewRequest } from './matches.js';
import { createTargetActions } from './targets.js';
import { createCatalogActions } from './rule-catalog.js';
import { createCaptureActions } from './capture.js';
import { createTelegramTransport } from './transport.js';
import { field, readAccountName } from './validation.js';

/** @typedef {ReturnType<typeof import('../settings/serverProfile.js').createServerProfile>} ServerProfile */
/** @typedef {Pick<ServerProfile, 'readServerEndpoint'> & Partial<Pick<ServerProfile,
 *   'serverEndpointRevision' | 'readServerCredentials' | 'saveServerCredentials' | 'clearServerCredentials'>>} ClientStore */
/** @typedef {Transport & {refreshEndpoint(snapshot?: Profile): Endpoint | null}} ClientConnection */
/** @typedef {ClientConnection & Omit<UnaryTransport, 'activeChannel'> & {
 *   activeChannel(): {openLoginStream(): LoginStream, updates: import('./wire.ts').Channel['updates']}
 * }} ClientTransport */
// The IPC adapter supplies the connection state and external link handler.
// Cancellation runs synchronously when the channel is reset.
/** @typedef {ClientConnection & {
 *   updates(): import('./wire.ts').Channel['updates'],
 *   readMatchAlerts(afterId: string): Promise<import('./wire.ts').WireOutput<'readMatchAlerts'>>
 * } & Omit<TelegramCalls, 'state' | 'restore' | 'openTelegramLink' | 'cancelLogin'>
 *   & {cancelLogin(): void}} TelegramClient */

/** @param {ClientStore} store @param {{loginIdleMs?: number}} [options] @returns {TelegramClient} */
export function createTelegramClient(store, { loginIdleMs = REQUEST_TIMEOUT.loginIdleMs } = {}) {
  /** @type {ReturnType<typeof createLogin> | undefined} */
  let login;
  /** @type {TelegramError | undefined} */
  let loginError;

  function cancelLogin() {
    login?.cancel();
    loginError = undefined;
  }

  /** @type {ClientTransport} */
  const transport = createTelegramTransport(store, cancelLogin);
  const { state, configure, restore, reset, refreshEndpoint, activeChannel, unary } = transport;

  return {
    state, configure, restore, reset, refreshEndpoint, cancelLogin,
    ...createSessionActions(transport),
    ...createTargetActions(transport),
    ...createCatalogActions(transport),
    ...createCaptureActions(transport),
    updates: () => activeChannel().updates,
    readMatchAlerts: afterId => unary('readMatchAlerts', { afterId }),
    ...workspaceActions(transport),
    ...dictionaryActions(transport),
    listMatches: createMatchReader(transport),
    getMatchUnreadCount: () => unary('getMatchUnreadCount', {}),
    getFilteredMatchUnreadCount: input => unary('getFilteredMatchUnreadCount', matchPage(input)),
    markFilteredMatchesViewed: input => unary('markFilteredMatchesViewed', matchPage(input)),
    markMatchesViewed: input => unary('markMatchesViewed', matchViewRequest(input)),
    markMatchesUnread: input => unary('markMatchesUnread', matchViewRequest(input)),
    probe: transport.probe,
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
