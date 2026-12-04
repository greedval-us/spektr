const { contextBridge, ipcRenderer } = require('electron');

async function requestDatabase(channel) {
  const result = await ipcRenderer.invoke(channel).catch(() => {
    throw new Error('Не удалось связаться с главным окном Spektr.');
  });
  if (result.error) throw new Error(result.error);
  return result.state;
}

async function requestMap(action, ...args) {
  const result = await ipcRenderer.invoke('spektr:map:' + action, ...args);
  if (result.error) throw new Error(result.error);
  return result.value;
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
  contextBridge.exposeInMainWorld('spektrMap', {
    tile: (region, key) => requestMap('tile', region, key),
    list: () => requestMap('list'),
    download: area => requestMap('download', area),
    cancel: () => requestMap('cancel'),
    remove: id => requestMap('remove', id),
    openCredits: id => requestMap('credits', id),
    onProgress: callback => {
      const listener = (_event, progress) => callback(progress);
      ipcRenderer.on('spektr:map:progress', listener);
      return () => ipcRenderer.removeListener('spektr:map:progress', listener);
    },
  });
}
