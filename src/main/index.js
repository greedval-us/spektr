import { ClientUpdater } from './updates/updater.js';
import { confirmPortableStartup } from './updates/windows.js';
import { app, dialog, ipcMain, nativeTheme, Notification, powerMonitor, safeStorage, shell } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DESKTOP_APP } from './config/desktop.js';
import { desktopMessages } from './resources/desktop.js';
import { MatchAlerts } from './matchAlerts.js';
import { WindowsLoginItem, traySwitch } from './settings/loginItem.js';
import { createTray } from './tray.js';
import { createMainWindow } from './window.js';
import { DEV_SERVER_URL } from '../shared/runtime.js';
import { createServerConnection } from './connection/connection.js';
import { setCertificateDirectory } from './connection/grpcClient.js';
import { createAutoConnection } from './connection/autoConnection.js';
import { registerServerIpc } from './connection/ipc.js';
import { registerSettingsIpc } from './settings/ipc.js';
import { createSettingsStore } from './settings/store.js';
import { createTelegramClient } from './grpc/client.js';
import { registerTelegramIpc, telegramHandlers } from './grpc/ipc.js';

app.setName(DESKTOP_APP.name);
app.setAppUserModelId(DESKTOP_APP.windowsAppId);
app.commandLine.appendSwitch('lang', DESKTOP_APP.locale);

/** @param {unknown} error */
function reportStartupError(error) {
  console.error(desktopMessages.startupFailed, error);
  dialog.showErrorBox(DESKTOP_APP.name, desktopMessages.windowFailed);
  app.exit(1);
}

function start() {
  setCertificateDirectory(join(app.getPath('userData'), 'certificates'));
  const rendererUrl = !app.isPackaged && process.env.SPEKTR_DEV === '1'
    ? DEV_SERVER_URL
    : pathToFileURL(join(app.getAppPath(), 'build', 'renderer', 'index.html')).href;
  const store = createSettingsStore(app.getPath('userData'), safeStorage);
  const telegram = createTelegramClient(store);
  /** @type {Electron.Tray | undefined} */
  let tray;
  const canHide = () => !!tray && !tray.isDestroyed();
  const mainWindow = createMainWindow(rendererUrl, () => connection.invalidate(), canHide);
  const { getContents } = mainWindow;
  const showWindow = () => mainWindow.open().catch(reportStartupError);
  try {
    tray = createTray(showWindow, () => app.quit());
  } catch (error) {
    console.error(desktopMessages.trayFailed, error);
  }
  app.once('before-quit', () => { tray?.destroy(); tray = undefined; });
  const alerts = new MatchAlerts({
    read: telegram.readMatchAlerts,
    checkpoint: store.alertCheckpoint,
    beep: () => shell.beep(),
    show(count, highest, missed) {
      if (!Notification.isSupported()) return;
      const notification = new Notification({
        title: DESKTOP_APP.name + (missed ? ' · Пока вы были отключены' : ' · Новые совпадения'),
        body: 'Сработок: ' + count + ' · Максимальный приоритет: ' + highest,
        silent: true,
      });
      notification.once('click', showWindow);
      notification.show();
    },
  });
  const connection = createAutoConnection({ store, telegram, publish(state) {
    alerts.connect(state.configured);
    const contents = getContents();
    if (contents && !contents.isDestroyed() && contents.getURL() === rendererUrl) contents.send('spektr:access-changed', state);
  } });
  try {
    const settings = store.read();
    alerts.configure(settings.priorityAlerts);
    nativeTheme.themeSource = settings.theme;
  } catch (error) {
    console.error(desktopMessages.themeReadFailed, error);
  }
  registerSettingsIpc({
    ipcMain, getContents, rendererUrl, store, nativeTheme, alerts,
    updater: new ClientUpdater(app, dialog, telegram.updates),
    loginItem: process.platform === 'win32' ? new WindowsLoginItem(app) : null,
  });
  registerServerIpc({
    ipcMain, rendererUrl, getContents,
    connection: createServerConnection(store, connection.sync),
  });
  registerTelegramIpc({ ipcMain, rendererUrl, getContents,
    telegram: telegramHandlers(telegram, connection, url => shell.openExternal(url)) });
  app.once('before-quit', () => alerts.connect(false));
  powerMonitor.on('resume', connection.wake);
  app.once('before-quit', () => powerMonitor.off('resume', connection.wake));
  app.once('before-quit', connection.stop);
  connection.sync();
  app.on('second-instance', (_event, args) => {
    if (!args.includes('--' + traySwitch)) void showWindow();
  });
  app.on('activate', showWindow);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  return mainWindow.open(canHide() && app.commandLine.hasSwitch(traySwitch));
}

if (app.requestSingleInstanceLock()) {
  app.whenReady().then(start).then(confirmPortableStartup).catch(reportStartupError);
} else {
  app.quit();
}
