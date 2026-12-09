import { app, dialog, ipcMain, nativeTheme, safeStorage, shell } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DESKTOP_APP } from './config/desktop.js';
import { desktopMessages } from './resources/desktop.js';
import { createMainWindow } from './window.js';
import { DEV_SERVER_URL } from '../shared/runtime.js';
import { createServerConnection } from './server/connection.js';
import { createAutoConnection } from './server/autoConnection.js';
import { registerServerIpc } from './server/ipc.js';
import { registerSettingsIpc } from './settings/ipc.js';
import { createSettingsStore } from './settings/store.js';
import { createTelegramClient } from './telegram/client.js';
import { registerTelegramIpc } from './telegram/ipc.js';
import { openTelegramLink } from './telegram/matches.js';

app.setName(DESKTOP_APP.name);
app.setAppUserModelId(DESKTOP_APP.windowsAppId);
app.commandLine.appendSwitch('lang', DESKTOP_APP.locale);

function reportStartupError(error) {
  console.error(desktopMessages.startupFailed, error);
  dialog.showErrorBox(DESKTOP_APP.name, desktopMessages.windowFailed);
  app.exit(1);
}

function start() {
  const rendererUrl = !app.isPackaged && process.env.SPEKTR_DEV === '1'
    ? DEV_SERVER_URL
    : pathToFileURL(join(app.getAppPath(), 'build', 'renderer', 'index.html')).href;
  const store = createSettingsStore(app.getPath('userData'), safeStorage);
  const telegram = createTelegramClient(store);
  const mainWindow = createMainWindow(rendererUrl, () => connection.invalidate());
  const { getContents } = mainWindow;
  const connection = createAutoConnection({ store, telegram, publish(state) {
    const contents = getContents();
    if (contents && !contents.isDestroyed() && contents.getURL() === rendererUrl) contents.send('spektr:access-changed', state);
  } });
  try {
    nativeTheme.themeSource = store.read().theme;
  } catch (error) {
    console.error(desktopMessages.themeReadFailed, error);
  }
  registerSettingsIpc({
    ipcMain, getContents, rendererUrl, store, nativeTheme,
  });
  registerServerIpc({
    ipcMain, rendererUrl, getContents,
    connection: createServerConnection(store, connection.sync),
  });
  registerTelegramIpc({ ipcMain, rendererUrl, getContents,
    telegram: { ...telegram, state: connection.state, restore: connection.wake,
      openTelegramLink: url => openTelegramLink(url, link => shell.openExternal(link)) } });
  app.once('before-quit', connection.stop);
  connection.sync();
  const showWindow = () => mainWindow.open().catch(reportStartupError);
  app.on('second-instance', showWindow);
  app.on('activate', showWindow);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  return mainWindow.open();
}

if (app.requestSingleInstanceLock()) {
  app.whenReady().then(start).catch(reportStartupError);
} else {
  app.quit();
}
