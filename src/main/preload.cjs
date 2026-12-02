const { contextBridge, ipcRenderer } = require('electron');

async function requestDatabase(channel) {
  const result = await ipcRenderer.invoke(channel).catch(() => {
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
  contextBridge.exposeInMainWorld('spektrDatabase', {
    read: () => requestDatabase('spektr:database:read'),
    open: () => requestDatabase('spektr:database:open'),
    create: () => requestDatabase('spektr:database:create'),
  });
}
