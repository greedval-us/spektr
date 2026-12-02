import { checkMainSender } from '../ipc.js';

export function registerSettingsIpc({ ipcMain, getContents, rendererUrl, store, nativeTheme }) {
  ipcMain.handle('spektr:settings:read', event => {
    checkMainSender(event, getContents(), rendererUrl);
    return store.read();
  });
  ipcMain.handle('spektr:settings:set', (event, key, value) => {
    checkMainSender(event, getContents(), rendererUrl);
    const saved = store.set(key, value);
    if (key === 'theme') nativeTheme.themeSource = saved.theme;
    return saved;
  });
}
