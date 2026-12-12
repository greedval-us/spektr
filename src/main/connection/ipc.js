import { checkMainSender } from '../ipc.js';
import { connectionMessages } from '../resources/connection.js';
import { ServerEndpointError } from './connection.js';

/** @param {{ipcMain: Electron.IpcMain, getContents(): Electron.WebContents | undefined, rendererUrl: string, connection: ReturnType<typeof import('./connection.js').createServerConnection>}} options */
export function registerServerIpc({ ipcMain, rendererUrl, getContents, connection }) {
  for (const action of /** @type {const} */ (['read', 'connect', 'disconnect'])) {
    ipcMain.handle('spektr:server:' + action, async (event, endpoint) => {
      checkMainSender(event, getContents(), rendererUrl);
      try {
        return { state: await connection[action](endpoint) };
      } catch (error) {
        return { error: error instanceof ServerEndpointError ? error.message : connectionMessages.endpointSaveFailed };
      }
    });
  }
}
