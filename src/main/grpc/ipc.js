// @ts-check
import { checkMainSender } from '../ipc.js';
import telegramChannels from '../preload.cjs';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';
import { openTelegramLink } from './matches.js';

/** @import { TelegramHandlers } from '../../shared/desktop.ts' */

/**
 * @param {ReturnType<typeof import('./client.js').createTelegramClient>} client
 * @param {ReturnType<typeof import('../connection/autoConnection.js').createAutoConnection>} connection
 * @param {(url: string) => Promise<void>} openExternal
 * @returns {TelegramHandlers}
 */
export function telegramHandlers(client, connection, openExternal) {
  return {
    ...client, state: connection.state, restore: connection.wake,
    openTelegramLink: url => openTelegramLink(url, openExternal),
  };
}

/**
 * @param {{ ipcMain: Electron.IpcMain, rendererUrl: string,
 *   getContents: () => Electron.WebContents | undefined, telegram: TelegramHandlers }} options
 */
export function registerTelegramIpc({ ipcMain, rendererUrl, getContents, telegram }) {
  for (const [name, channel] of Object.entries(telegramChannels)) {
    const action = /** @type {keyof TelegramHandlers} */ (name);
    ipcMain.handle(channel, async (event, input) => {
      checkMainSender(event, getContents(), rendererUrl);
      try {
        return { state: await telegram[action](input) };
      } catch (error) {
        return error instanceof TelegramError
          ? { error: error.message, code: error.publicCode }
          : { error: telegramMessages.requestFailed, code: 'UNKNOWN' };
      }
    });
  }
}
