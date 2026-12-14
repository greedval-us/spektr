import { DESKTOP_APP } from '../config/desktop.js';

export const traySwitch = 'start-in-tray';

// Only the main process chooses the executable and arguments. A portable build
// runs from a temporary extraction directory that disappears after shutdown.
export class WindowsLoginItem {
  #app;
  #options;

  /** @param {Pick<Electron.App, 'isPackaged' | 'getAppPath' | 'getLoginItemSettings' | 'setLoginItemSettings'>} app
   * @param {string} [portablePath] */
  constructor(app, portablePath = process.env.PORTABLE_EXECUTABLE_FILE) {
    this.#app = app;
    const args = app.isPackaged ? [] : ['"' + app.getAppPath() + '"'];
    this.#options = {
      path: app.isPackaged && portablePath ? portablePath : process.execPath,
      args: [...args, '--' + traySwitch],
    };
  }

  read() {
    const state = this.#app.getLoginItemSettings(this.#options);
    return state.openAtLogin && state.executableWillLaunchAtLogin;
  }

  /** @param {boolean} enabled */
  set(enabled) {
    this.#app.setLoginItemSettings({
      ...this.#options, name: DESKTOP_APP.windowsAppId, openAtLogin: enabled, enabled,
    });
    return this.read();
  }
}
