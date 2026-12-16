import { BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { downloadVerified, newerRelease } from './release.js';
import { installWindows } from './windows.js';

export class ClientUpdater {
  #busy = false;
  #source;
  #app;
  #dialog;

  /** @param {Electron.App} app @param {Electron.Dialog} dialog @param {() => ReturnType<typeof import('../grpc/updates.js').updateSource>} source */
  constructor(app, dialog, source) {
    this.#app = app;
    this.#dialog = dialog;
    this.#source = source;
  }

  /** @param {Electron.WebContents} contents */
  async check(contents) {
    if (!this.#app.isPackaged || process.platform !== 'win32') return { message: 'Обновление доступно в сборке для Windows.' };
    if (this.#busy) return { message: 'Проверка или загрузка уже выполняется.' };
    const portable = process.env.PORTABLE_EXECUTABLE_FILE;
    const variant = portable ? 'portable' : 'setup';
    const current = this.#app.getVersion();
    const window = BrowserWindow.fromWebContents(contents);
    const progress = (/** @type {number} */ value) => {
      if (window && !window.isDestroyed()) window.setProgressBar(value);
    };
    this.#busy = true;
    let path;
    let stage;
    let message = 'Подключитесь к серверу в настройках Spektr.';
    try {
      const source = this.#source();
      message = 'Не удалось проверить обновление. Проверьте версию сервера и подпись релиза.';
      const release = newerRelease(await source.latest(variant), variant, current);
      if (!release) return { message: 'Spektr ' + current + ' · На сервере нет новой версии.' };
      if (!window || window.isDestroyed()) return { message: 'Проверка отменена.' };
      const { response } = await this.#dialog.showMessageBox(window, {
        type: 'question', buttons: ['Скачать и установить', 'Позже'], cancelId: 1, defaultId: 1,
        message: 'Обновить Spektr ' + current + ' до ' + release.version + '?',
        detail: (portable ? 'Portable' : 'Установленная версия') + ' · ' + Math.ceil(release.size / 1048576) +
          ' МБ. После загрузки приложение закроется. Сохраните изменения.',
      });
      if (response !== 0) return { message: 'Доступна версия ' + release.version + '.' };
      message = 'Не удалось загрузить или проверить файл. Проверьте подключение к серверу и доступ к папке программы.';
      if (portable) stage = await mkdtemp(join(dirname(portable), '.spektr-update-'));
      path = stage ? join(stage, 'Spektr.exe') : join(this.#app.getPath('temp'), 'Spektr-' + randomUUID() + '.exe');
      await downloadVerified(source.download(release), release, path, progress);
      message = 'Не удалось запустить обновление в Windows.';
      await installWindows(path, portable, release.sha256, this.#app.getPath('userData'));
      stage = undefined;
      path = undefined;
      this.#app.quit();
      return { message: 'Запущено обновление.' };
    } catch {
      if (stage) await rm(stage, { recursive: true, force: true }).catch(() => {});
      else if (path) await rm(path, { force: true }).catch(() => {});
      return { message };
    } finally {
      this.#busy = false;
      if (!contents.isDestroyed()) progress(-1);
    }
  }
}
