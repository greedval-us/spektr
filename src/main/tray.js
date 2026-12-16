import { Menu, Tray } from 'electron';
import { DESKTOP_APP } from './config/desktop.js';
import { appIcon } from './appIcon.js';

/** @param {() => void} show @param {() => void} quit */
export function createTray(show, quit) {
  const tray = new Tray(appIcon);
  try {
    tray.setToolTip(DESKTOP_APP.name);
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Открыть ' + DESKTOP_APP.name, click: show },
      { type: 'separator' },
      { label: 'Выйти', click: quit },
    ]));
    tray.on('click', show);
    return tray;
  } catch (error) {
    tray.destroy();
    throw error;
  }
}
