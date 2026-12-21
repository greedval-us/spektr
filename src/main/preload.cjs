// @ts-check
// Sandboxed preloads cannot require local modules. Main imports this same
// allowlist without loading Electron or installing a renderer bridge.
/** @type {import('../shared/desktop.ts').TelegramChannels} */
const actions = {
  state: 'none', restore: 'none', listSessions: 'none',
  cancelLogin: 'none', listCaptureScenarios: 'none', getMatchUnreadCount: 'none',
  listSessionErrors: 'input', connectSession: 'input', deleteSession: 'input',
  startLogin: 'input', answerLogin: 'input', setParticipation: 'input',
  listTargets: 'input', listSessionTargets: 'input', listSessionMemberships: 'input',
  getSessionMembership: 'input', addTarget: 'input', addTargets: 'input',
  deleteTarget: 'input', retryTarget: 'input', saveCaptureScenario: 'input',
  listMonitoring: 'input', listDeferredReplies: 'input', controlSource: 'input',
  deleteCaptureScenario: 'input', getChatCapture: 'input', setChatCapture: 'input',
  listPriorities: 'input', listRules: 'input', saveRule: 'input', importRules: 'input',
  getDictionary: 'none', saveDictionaryEntry: 'input', dictionarySnapshot: 'input',
  deleteRule: 'input', saveCollection: 'input', deleteCollection: 'input',
  saveReview: 'input', previewRules: 'input', getActivity: 'none', setPreferences: 'input', requestBackup: 'none',
  readConversation: 'input', resolveMatchLink: 'input', readAttachment: 'input', readAvatar: 'input',
  listMatches: 'input', getFilteredMatchUnreadCount: 'input', markFilteredMatchesViewed: 'input',
  openTelegramLink: 'input', markMatchesViewed: 'input', markMatchesUnread: 'input',
  previewSessionCleanup: 'input', cleanSession: 'input', getSessionCleanup: 'input',
};
/** @param {string} action */
const telegramChannel = action => 'spektr:telegram:' + action;
const telegramChannels = Object.freeze(Object.fromEntries(
  Object.keys(actions).map(action => [action, telegramChannel(action)]),
));

if (process.isMainFrame) {
  const { contextBridge, ipcRenderer } = require('electron');

  /** @param {unknown} reply @returns {reply is { state: unknown } | { error: string, code: string }} */
  function isReply(reply) {
    if (!reply || typeof reply !== 'object') return false;
    if ('error' in reply) return typeof reply.error === 'string' && 'code' in reply && typeof reply.code === 'string';
    return 'state' in reply;
  }

  /** @param {string} channel @param {unknown[]} args */
  async function requestResult(channel, ...args) {
    try {
      /** @type {unknown} */
      const reply = await ipcRenderer.invoke(channel, ...args);
      if (isReply(reply)) return reply;
      return { error: 'Некорректный ответ главного окна Spektr.', code: 'UNKNOWN' };
    } catch {
      return { error: 'Не удалось связаться с главным окном Spektr.', code: 'UNKNOWN' };
    }
  }

  /** @param {Awaited<ReturnType<typeof requestResult>>} result */
  function unwrap(result) {
    if ('error' in result) throw new Error(result.error);
    return result.state;
  }

  /** @param {string} channel @param {unknown[]} args */
  const requestState = (channel, ...args) => requestResult(channel, ...args).then(unwrap);
  /** @type {Record<string, (input?: unknown) => Promise<unknown>>} */
  const telegram = {};
  /** @type {typeof telegram} */
  const results = {};
  for (const [action, mode] of Object.entries(actions)) {
    const channel = telegramChannel(action);
    /** @param {typeof requestState} request */
    const bind = request => mode === 'none' ? () => request(channel) : (/** @type {unknown} */ input) => request(channel, input);
    telegram[action] = bind(requestState);
    results[action] = bind(requestResult);
  }
  /** @param {string} channel @param {unknown[]} args */
  async function requestSettings(channel, ...args) {
    /** @type {unknown} */
    const settings = await ipcRenderer.invoke(channel, ...args);
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new Error('Некорректные настройки Spektr.');
    return settings;
  }
  contextBridge.exposeInMainWorld('spektrSettings', {
    checkUpdate: () => requestSettings('spektr:settings:update'),
    read: () => requestSettings('spektr:settings:read'),
    /** @param {boolean} [enabled] */
    startup: enabled => requestSettings('spektr:settings:startup', enabled),
    /** @param {string} key @param {unknown} value */
    set: (key, value) => requestSettings('spektr:settings:set', key, value),
  });
  contextBridge.exposeInMainWorld('spektrServer', {
    read: () => requestState('spektr:server:read'),
    /** @param {unknown} endpoint */
    connect: endpoint => requestState('spektr:server:connect', endpoint),
    disconnect: () => requestState('spektr:server:disconnect'),
  });
  contextBridge.exposeInMainWorld('spektrTelegram', {
    ...telegram,
    // A plain reply preserves the status even when contextBridge copies only Error.message.
    results,
    /** @param {(state: import('../shared/connection.ts').Access) => void} listener */
    onAccessChanged(listener) {
      /** @type {Parameters<typeof ipcRenderer.on>[1]} */
      const handler = (_event, state) => listener(state);
      ipcRenderer.on('spektr:access-changed', handler);
      return () => ipcRenderer.removeListener('spektr:access-changed', handler);
    },
  });
} else if (typeof module !== 'undefined') {
  module.exports = telegramChannels;
}
