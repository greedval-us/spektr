import { checkMainSender } from '../ipc.js';
import telegramChannels from '../preload.cjs';
import { telegramMessages } from '../resources/telegram.js';
import { TelegramError } from './errors.js';

export function registerTelegramIpc({ ipcMain, rendererUrl, getContents, telegram }) {
  for (const [action, channel] of Object.entries(telegramChannels)) {
    ipcMain.handle(channel, async (event, input) => {
      checkMainSender(event, getContents(), rendererUrl);
      try {
        return { state: await telegram[action](input) };
      } catch (error) {
        return { error: error instanceof TelegramError ? error.message : telegramMessages.requestFailed };
      }
    });
  }
}
