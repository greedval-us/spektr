import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, isValidSetting } from '../../shared/preferences.js';

function publicSettings(data) {
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(settings)) {
    if (isValidSetting(key, data[key])) settings[key] = data[key];
  }
  return settings;
}

export function createSettingsStore(directory) {
  const file = join(directory, 'settings.json');

  function readDocument() {
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch (error) {
      if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
      throw error;
    }
  }

  function set(key, value) {
    if (!isValidSetting(key, value)) throw new TypeError('Недопустимая настройка или значение.');
    const previous = readDocument();
    // Supply defaults for missing fields, preserving values written by newer versions.
    const next = { ...publicSettings(previous), ...previous, [key]: value };
    mkdirSync(directory, { recursive: true });
    const temporary = join(directory, `settings-${randomUUID()}.tmp`);
    try {
      writeFileSync(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      renameSync(temporary, file);
    } finally {
      rmSync(temporary, { force: true });
    }
    return publicSettings(next);
  }

  return { read: () => publicSettings(readDocument()), set };
}
