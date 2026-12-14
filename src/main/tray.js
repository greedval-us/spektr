import { Menu, nativeImage, Tray } from 'electron';
import { DESKTOP_APP } from './config/desktop.js';

// Opaque BGRA pixels keep the small spectrum visible on light and dark taskbars.
function trayIcon() {
  const size = 32;
  const bitmap = Buffer.alloc(size * size * 4);
  const bars = [5, 10, 7, 12, 6];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(0, Math.abs(x - 15.5) - 8);
      const dy = Math.max(0, Math.abs(y - 15.5) - 8);
      if (dx * dx + dy * dy > 56) continue;
      const height = bars[Math.floor((x - 5) / 5)] ?? 0;
      const bright = (x - 5) % 5 < 3 && Math.abs(y - 15.5) < height;
      bitmap.writeUInt32LE(bright ? 0xffffffff : 0xff2855cb, (y * size + x) * 4);
    }
  }
  return nativeImage.createFromBitmap(bitmap, { width: size, height: size });
}

/** @param {() => void} show @param {() => void} quit */
export function createTray(show, quit) {
  const tray = new Tray(trayIcon());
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
