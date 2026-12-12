import { BrowserWindow, nativeTheme } from 'electron';
import { join } from 'node:path';
import { DESKTOP_APP, WINDOW_BACKGROUND, WINDOW_SIZE } from './config/desktop.js';

/** @param {string} rendererUrl @param {() => void} invalidateConnection */
export function createMainWindow(rendererUrl, invalidateConnection) {
  /** @type {BrowserWindow | undefined} */
  let mainWindow;

  async function open() {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      return;
    }

    const window = new BrowserWindow({
      title: DESKTOP_APP.name,
      ...WINDOW_SIZE,
      show: false,
      backgroundColor: nativeTheme.shouldUseDarkColors ? WINDOW_BACKGROUND.dark : WINDOW_BACKGROUND.light,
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
    webContents.on('did-navigate', invalidateConnection);
    webContents.on('render-process-gone', invalidateConnection);
    webContents.once('destroyed', invalidateConnection);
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

  function getContents() {
    return mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : undefined;
  }

  return { open, getContents };
}
