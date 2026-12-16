import { BrowserWindow, nativeTheme } from 'electron';
import { join } from 'node:path';
import { appIcon } from './appIcon.js';
import { DESKTOP_APP, WINDOW_BACKGROUND, WINDOW_SIZE } from './config/desktop.js';

/** @param {Electron.BrowserWindow} window */
function revealWindow(window) {
  if (window.isMinimized()) window.restore();
  if (!window.isVisible()) window.show();
  // Windows can consume the first ShowWindow request with the launcher's SW_HIDE.
  if (process.platform === 'win32' && !window.isVisible()) window.show();
  window.focus();
}

/** @param {string} rendererUrl @param {() => void} invalidateConnection @param {() => boolean} canHide */
export function createMainWindow(rendererUrl, invalidateConnection, canHide) {
  /** @type {BrowserWindow | undefined} */
  let mainWindow;

  async function open(hidden = false) {
    if (mainWindow) {
      revealWindow(mainWindow);
      return;
    }

    const window = new BrowserWindow({
      title: DESKTOP_APP.name,
      icon: appIcon,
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

    let reveal = !hidden;
    window.on('close', event => {
      if (!canHide() || webContents.isCrashed()) return;
      event.preventDefault();
      reveal = false;
      window.hide();
    });
    window.once('ready-to-show', () => { if (reveal) revealWindow(window); });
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
