import { desktopMessages } from '../resources/desktop.js';
import { checkMainSender } from '../ipc.js';

/** @param {{ipcMain: Electron.IpcMain, getContents(): Electron.WebContents | undefined, rendererUrl: string, store: ReturnType<typeof import('./store.js').createSettingsStore>, nativeTheme: Electron.NativeTheme, alerts?: import('../matchAlerts.js').MatchAlerts,
 * updater?: import('../updates/updater.js').ClientUpdater,
 * loginItem?: import('./loginItem.js').WindowsLoginItem | null}} options */
export function registerSettingsIpc({ ipcMain, getContents, rendererUrl, store, nativeTheme, alerts, loginItem, updater }) {
  if (updater) ipcMain.handle('spektr:settings:update', event => {
    checkMainSender(event, getContents(), rendererUrl);
    return updater.check(event.sender);
  });
  ipcMain.handle('spektr:settings:startup', (event, enabled) => {
    checkMainSender(event, getContents(), rendererUrl);
    if (enabled !== undefined && typeof enabled !== 'boolean') throw new TypeError(desktopMessages.invalidSetting);
    if (!loginItem) return { supported: false, enabled: false };
    return { supported: true, enabled: enabled === undefined ? loginItem.read() : loginItem.set(enabled) };
  });
  ipcMain.handle('spektr:settings:read', event => {
    checkMainSender(event, getContents(), rendererUrl);
    return store.read();
  });
  ipcMain.handle('spektr:settings:set', (event, key, value) => {
    checkMainSender(event, getContents(), rendererUrl);
    const saved = store.set(key, value);
    if (key === 'priorityAlerts') alerts?.configure(saved.priorityAlerts);
    if (key === 'theme') nativeTheme.themeSource = saved.theme;
    return saved;
  });
}
