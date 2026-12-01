import { app, BrowserWindow, dialog } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEV_SERVER_URL } from '../shared/runtime.js';

app.setName('Spektr');
app.setAppUserModelId('com.greedval.spektr');
app.commandLine.appendSwitch('lang', 'ru');

let mainWindow;

async function openMainWindow() {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    return;
  }

  const rendererUrl = !app.isPackaged && process.env.SPEKTR_DEV === '1'
    ? DEV_SERVER_URL
    : pathToFileURL(join(app.getAppPath(), 'build', 'renderer', 'index.html')).href;
  const window = new BrowserWindow({
    title: app.getName(),
    width: 1000,
    height: 680,
    minWidth: 360,
    minHeight: 280,
    show: false,
    backgroundColor: '#f7f7f5',
    webPreferences: {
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

if (app.requestSingleInstanceLock()) {
  const showWindow = () => app.whenReady().then(openMainWindow).catch(reportStartupError);
  app.on('second-instance', showWindow);
  app.on('activate', showWindow);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  showWindow();
} else {
  app.quit();
}
