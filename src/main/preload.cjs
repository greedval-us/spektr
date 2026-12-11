const { contextBridge, ipcRenderer } = require('electron');

async function requestState(channel, ...args) {
  const result = await ipcRenderer.invoke(channel, ...args).catch(() => {
    throw new Error('Не удалось связаться с главным окном Spektr.');
  });
  if (result.error) throw new Error(result.error);
  return result.state;
}

if (process.isMainFrame) {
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
    state: () => requestState('spektr:telegram:state'),
    restore: () => requestState('spektr:telegram:restore'),
    onAccessChanged(listener) {
      const handler = (_event, state) => listener(state);
      ipcRenderer.on('spektr:access-changed', handler);
      return () => ipcRenderer.removeListener('spektr:access-changed', handler);
    },
    listSessions: () => requestState('spektr:telegram:listSessions'),
    listSessionErrors: page => requestState('spektr:telegram:listSessionErrors', page),
    connectSession: session => requestState('spektr:telegram:connectSession', session),
    deleteSession: session => requestState('spektr:telegram:deleteSession', session),
    setParticipation: preference => requestState('spektr:telegram:setParticipation', preference),
    previewSessionCleanup: session => requestState('spektr:telegram:previewSessionCleanup', session),
    cleanSession: confirmation => requestState('spektr:telegram:cleanSession', confirmation),
    getSessionCleanup: job => requestState('spektr:telegram:getSessionCleanup', job),
    startLogin: session => requestState('spektr:telegram:startLogin', session),
    answerLogin: answer => requestState('spektr:telegram:answerLogin', answer),
    cancelLogin: () => requestState('spektr:telegram:cancelLogin'),
    listTargets: page => requestState('spektr:telegram:listTargets', page),
    listSessionTargets: page => requestState('spektr:telegram:listSessionTargets', page),
    listSessionMemberships: page => requestState('spektr:telegram:listSessionMemberships', page),
    getSessionMembership: group => requestState('spektr:telegram:getSessionMembership', group),
    listCaptureScenarios: () => requestState('spektr:telegram:listCaptureScenarios'),
    saveCaptureScenario: input => requestState('spektr:telegram:saveCaptureScenario', input),
    deleteCaptureScenario: input => requestState('spektr:telegram:deleteCaptureScenario', input),
    getChatCapture: input => requestState('spektr:telegram:getChatCapture', input),
    setChatCapture: input => requestState('spektr:telegram:setChatCapture', input),
    addTarget: target => requestState('spektr:telegram:addTarget', target),
    addTargets: text => requestState('spektr:telegram:addTargets', text),
    deleteTarget: target => requestState('spektr:telegram:deleteTarget', target),
    retryTarget: target => requestState('spektr:telegram:retryTarget', target),
    listRules: input => requestState('spektr:telegram:listRules', input),
    listMatches: input => requestState('spektr:telegram:listMatches', input),
    getMatchUnreadCount: () => requestState('spektr:telegram:getMatchUnreadCount'),
    markMatchesViewed: input => requestState('spektr:telegram:markMatchesViewed', input),
    openTelegramLink: url => requestState('spektr:telegram:openTelegramLink', url),
    saveRule: input => requestState('spektr:telegram:saveRule', input),
    importRules: input => requestState('spektr:telegram:importRules', input),
    deleteRule: input => requestState('spektr:telegram:deleteRule', input),
    saveCollection: input => requestState('spektr:telegram:saveCollection', input),
    deleteCollection: input => requestState('spektr:telegram:deleteCollection', input),
  });
}
