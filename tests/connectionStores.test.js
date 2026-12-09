import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia } from 'pinia';
import { DEFAULT_SETTINGS } from '../src/shared/config/preferences.js';
import { useConnectionStore } from '../src/renderer/stores/connection.js';
import { usePreferencesStore } from '../src/renderer/stores/preferences.js';

function withWindow(t, services) {
  const previous = globalThis.window;
  globalThis.window = Object.assign(new EventTarget(), services);
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
}

test('a newer access notification wins over an earlier restore and a late status read', async t => {
  const restore = Promise.withResolvers();
  const read = Promise.withResolvers();
  let published;
  let restores = 0;
  withWindow(t, { spektrTelegram: {
    restore() { restores++; return restore.promise; },
    state: () => read.promise,
    onAccessChanged(listener) { published = listener; return () => { published = null; }; },
  } });
  const connection = useConnectionStore(createPinia());
  const starting = connection.start();
  window.dispatchEvent(new Event('online'));
  const refreshing = connection.refresh();
  const connected = { ip: '127.0.0.1', configured: true };
  published(connected);
  restore.resolve({ ...connected, configured: false });
  read.reject(new Error('obsolete'));
  await Promise.all([starting, refreshing]);
  assert.equal(restores, 1);
  assert.equal(connection.access, connected);
  assert.equal(connection.accessError, '');
  assert.equal(connection.restoring, false);
  connection.$dispose();
  assert.equal(published, null);
  window.dispatchEvent(new Event('online'));
  assert.equal(restores, 1);
});

test('an earlier failed save cannot overwrite a newer preference or its success status', async t => {
  const first = Promise.withResolvers();
  withWindow(t, { spektrSettings: {
    read: async () => ({ ...DEFAULT_SETTINGS }),
    set: (_key, value) => value === 'dark' ? first.promise : Promise.resolve(),
  } });
  const preferences = usePreferencesStore(createPinia());
  await preferences.load();
  const earlierWrite = preferences.setPreference('theme', 'dark');
  await preferences.setPreference('theme', 'light');
  first.reject(new Error('obsolete'));
  await earlierWrite;
  assert.equal(preferences.settings.theme, 'light');
  assert.equal(preferences.error, '');
});
