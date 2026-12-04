import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';
import { databasePaths } from './database.mjs';

const temporary = mkdtempSync(join(tmpdir(), 'spektr-desktop-'));
const profile = join(temporary, 'profile');
const databases = join(temporary, 'databases');
const paths = databasePaths(databases);
const fixture = fileURLToPath(new URL('./window.mjs', import.meta.url));
const env = { ...process.env, SPEKTR_DEV: '0' };
delete env.ELECTRON_RUN_AS_NODE;
try {
  mkdirSync(databases);
  for (const launch of ['initial', 'restart', 'missing', 'unavailable']) {
    if (launch === 'missing') renameSync(paths.selected, paths.moved);
    if (launch === 'unavailable') copyFileSync(paths.foreign, paths.created);
    const args = [fixture, `--user-data-dir=${profile}`, `--test-launch=${launch}`, `--test-databases=${databases}`];
    const result = spawnSync(electron, args, {
      env, encoding: 'utf8', windowsHide: true, timeout: 30000,
    });
    if (result.error) throw result.error;
    const output = [result.stdout, result.stderr].join('\n');
    assert.equal(result.status, 0, `${launch}\n${output}`);
    assert.match(output, /SPEKTR_WINDOW_READY/);
  }
  console.log('Electron проверил навигацию, оформление, базу данных и повторное открытие карты без сети.');
} finally {
  rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
