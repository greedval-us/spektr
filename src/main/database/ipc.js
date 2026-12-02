import { checkMainSender } from '../ipc.js';
import { DatabaseError } from './store.js';

export function registerDatabaseIpc({ ipcMain, rendererUrl, getWindow, dialog, store }) {
  let choosing = false;
  const filters = [{ name: 'Базы данных Spektr', extensions: ['sqlite', 'sqlite3', 'db'] }];

  async function choose(event, create) {
    if (choosing) throw new DatabaseError('Сначала завершите выбор файла в открытом окне.');
    choosing = true;
    try {
      const owner = getWindow();
      const result = create
        ? await dialog.showSaveDialog(owner, { title: 'Создать базу данных Spektr', defaultPath: 'Spektr.sqlite', filters })
        : await dialog.showOpenDialog(owner, { title: 'Открыть базу данных Spektr', properties: ['openFile'], filters });
      checkMainSender(event, getWindow()?.webContents, rendererUrl);
      if (result.canceled) return store.read();
      return create ? store.create(result.filePath) : store.open(result.filePaths[0]);
    } finally {
      choosing = false;
    }
  }

  function handle(channel, action) {
    ipcMain.handle(channel, async event => {
      checkMainSender(event, getWindow()?.webContents, rendererUrl);
      try {
        return { state: await action(event) };
      } catch (error) {
        return { error: error instanceof DatabaseError ? error.message : 'Не удалось выполнить операцию с базой данных.' };
      }
    });
  }

  handle('spektr:database:read', () => store.read());
  handle('spektr:database:open', event => choose(event, false));
  handle('spektr:database:create', event => choose(event, true));
}
