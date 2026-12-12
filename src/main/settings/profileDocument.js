import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SETTINGS } from '../../shared/config/preferences.js';

/** @param {string} directory */
export function createProfileDocument(directory) {
  const file = join(directory, 'settings.json');

  /** @returns {import('./serverProfile.js').ProfileData} */
  function read() {
    try {
      /** @type {unknown} */
      const data = JSON.parse(readFileSync(file, 'utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      return /** @type {Record<string, unknown>} */ (data);
    } catch (error) {
      if ((error instanceof Error && 'code' in error && error.code === 'ENOENT') || error instanceof SyntaxError) return {};
      throw error;
    }
  }

  /** @param {Record<string, unknown>} data */
  function write(data) {
    // Fill missing fields while preserving values written by newer versions.
    const next = { ...DEFAULT_SETTINGS, ...data };
    mkdirSync(directory, { recursive: true });
    const temporary = join(directory, `settings-${randomUUID()}.tmp`);
    try {
      writeFileSync(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      renameSync(temporary, file);
    } finally {
      rmSync(temporary, { force: true });
    }
  }

  return { read, write };
}
