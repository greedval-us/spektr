import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEV_SERVER_URL } from '../shared/runtime.js';
import { registerDatabaseIpc } from './database/ipc.js';
import { createDatabaseStore } from './database/store.js';
import { registerMapIpc } from './map/ipc.js';
import { createMapTileFetcher } from './map/provider.js';
import { createMapRegionStore } from './map/regions.js';
import { registerSettingsIpc } from './settings/ipc.js';
import { createSettingsStore } from './settings/store.js';

app.setName('Spektr');
app.setAppUserModelId('com.greedval.spektr');
app.commandLine.appendSwitch('lang', 'ru');

let mainWindow;

async function openMainWindow(rendererUrl) {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    return;
  }

  const window = new BrowserWindow({
    title: app.getName(),
    width: 1000,
    height: 680,
    minWidth: 360,
    minHeight: 280,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1f' : '#f6f6f8',
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow = window;
  window.removeMenu();
  const { webContents } = window;
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  webContents.on('will-navigate', (event, url) => {
    if ((event.url ?? url) !== rendererUrl) event.preventDefault();
  });
  webContents.on('will-redirect', event => event.preventDefault());
  webContents.session.setPermissionCheckHandler(() => false);
  webContents.session.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));

  window.once('ready-to-show', () => window.show());
  window.once('closed', () => { mainWindow = undefined; });
  try {
    await window.loadURL(rendererUrl);
  } catch (error) {
    if (!window.isDestroyed()) throw error;
  }
}

function reportStartupError(error) {
  console.error('Ошибка запуска Spektr', error);
  dialog.showErrorBox('Spektr', 'Не удалось открыть главное окно. Проверьте сборку и повторите запуск.');
  app.exit(1);
}

function start() {
  const rendererUrl = !app.isPackaged && process.env.SPEKTR_DEV === '1'
    ? DEV_SERVER_URL
    : pathToFileURL(join(app.getAppPath(), 'build', 'renderer', 'index.html')).href;
  const store = createSettingsStore(app.getPath('userData'));
  try {
    nativeTheme.themeSource = store.read().theme;
  } catch (error) {
    console.error('Не удалось прочитать тему Spektr', error);
  }
  registerSettingsIpc({
    ipcMain, getContents: () => mainWindow?.webContents, rendererUrl, store, nativeTheme,
  });
  registerDatabaseIpc({
    ipcMain, rendererUrl, getWindow: () => mainWindow, dialog,
    store: createDatabaseStore(app.getPath('userData')),
  });
  const fetchTile = createMapTileFetcher(`Spektr/${app.getVersion()} (https://github.com/greedval-us/spektr)`);
  registerMapIpc({
    ipcMain, rendererUrl, getContents: () => mainWindow?.webContents, fetchTile,
    store: createMapRegionStore(app.getPath('userData'), { fetchTile }),
    openExternal: url => shell.openExternal(url),
  });
  const showWindow = () => openMainWindow(rendererUrl).catch(reportStartupError);
  app.on('second-instance', showWindow);
  app.on('activate', showWindow);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  return openMainWindow(rendererUrl);
}

if (app.requestSingleInstanceLock()) {
  app.whenReady().then(start).catch(reportStartupError);
} else {
  app.quit();
}
