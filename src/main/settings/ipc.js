import { checkMainSender } from '../ipc.js';

/** @param {{ipcMain: Electron.IpcMain, getContents(): Electron.WebContents | undefined, rendererUrl: string, store: ReturnType<typeof import('./store.js').createSettingsStore>, nativeTheme: Electron.NativeTheme}} options */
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
