// Sandboxed preloads cannot require local modules. Main imports this same
// allowlist without loading Electron or installing a renderer bridge.
const noInput = new Set(['state', 'restore', 'listSessions', 'cancelLogin', 'listCaptureScenarios', 'getMatchUnreadCount']);
const telegramChannels = Object.freeze(Object.fromEntries([
  ...noInput, 'listSessionErrors', 'connectSession', 'deleteSession', 'startLogin', 'answerLogin', 'setParticipation',
  'listTargets', 'listSessionTargets', 'listSessionMemberships', 'getSessionMembership',
  'addTarget', 'addTargets', 'deleteTarget', 'retryTarget',
  'saveCaptureScenario', 'deleteCaptureScenario', 'getChatCapture', 'setChatCapture',
  'listRules', 'saveRule', 'importRules', 'deleteRule', 'saveCollection', 'deleteCollection',
  'listMatches', 'openTelegramLink', 'markMatchesViewed', 'previewSessionCleanup', 'cleanSession', 'getSessionCleanup',
].map(action => [action, 'spektr:telegram:' + action])));

if (process.isMainFrame) {
  const { contextBridge, ipcRenderer } = require('electron');

  async function requestResult(channel, ...args) {
    try {
      return await ipcRenderer.invoke(channel, ...args);
    } catch {
      return { error: 'Не удалось связаться с главным окном Spektr.', code: 'UNKNOWN' };
    }
  }

  function unwrap(result) {
    if (result.error) throw new Error(result.error);
    return result.state;
  }

  const requestState = (channel, ...args) => requestResult(channel, ...args).then(unwrap);
  const telegram = {};
  const results = {};
  for (const [action, channel] of Object.entries(telegramChannels)) {
    const bind = request => noInput.has(action) ? () => request(channel) : input => request(channel, input);
    telegram[action] = bind(requestState);
    results[action] = bind(requestResult);
  }
  contextBridge.exposeInMainWorld('spektrSettings', {
    read: () => ipcRenderer.invoke('spektr:settings:read'),
    set: (key, value) => ipcRenderer.invoke('spektr:settings:set', key, value),
  });
  contextBridge.exposeInMainWorld('spektrServer', {
    read: () => requestState('spektr:server:read'),
    connect: endpoint => requestState('spektr:server:connect', endpoint),
    disconnect: () => requestState('spektr:server:disconnect'),
  });
  contextBridge.exposeInMainWorld('spektrTelegram', {
    ...telegram,
    // A plain reply preserves the status even when contextBridge copies only Error.message.
    results,
    onAccessChanged(listener) {
      const handler = (_event, state) => listener(state);
      ipcRenderer.on('spektr:access-changed', handler);
      return () => ipcRenderer.removeListener('spektr:access-changed', handler);
    },
  });
} else if (typeof module !== 'undefined') {
  module.exports = telegramChannels;
}
