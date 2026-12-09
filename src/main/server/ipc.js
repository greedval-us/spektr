import { checkMainSender } from '../ipc.js';
import { connectionMessages } from '../resources/connection.js';
import { ServerEndpointError } from './connection.js';

export function registerServerIpc({ ipcMain, rendererUrl, getContents, connection }) {
  for (const action of ['read', 'connect', 'disconnect']) {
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
