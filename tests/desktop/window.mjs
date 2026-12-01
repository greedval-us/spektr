import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { app } from 'electron';

const profile = app.commandLine.getSwitchValue('user-data-dir');
assert.ok(profile, 'Запустите проверку с временным профилем.');
app.setPath('userData', profile);
app.setAppPath(fileURLToPath(new URL('../../', import.meta.url)));

app.once('browser-window-created', (_event, window) => {
  window.webContents.once('did-finish-load', async () => {
    try {
      const screen = await window.webContents.executeJavaScript(`({
        title: document.title,
        heading: document.querySelector('main h1')?.textContent,
        language: document.documentElement.lang,
        node: typeof window.require
      })`);
      assert.deepEqual(screen, { title: 'Spektr', heading: 'Spektr', language: 'ru', node: 'undefined' });
      console.log('SPEKTR_WINDOW_READY');
      app.quit();
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
await import('../../src/main/index.js');
