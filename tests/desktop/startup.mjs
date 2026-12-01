import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const profile = mkdtempSync(join(tmpdir(), 'spektr-desktop-'));
const fixture = fileURLToPath(new URL('./window.mjs', import.meta.url));
const env = { ...process.env, SPEKTR_DEV: '0' };
delete env.ELECTRON_RUN_AS_NODE;
try {
  const result = spawnSync(electron, [fixture, `--user-data-dir=${profile}`], {
    env, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  if (result.error) throw result.error;
  const output = [result.stdout, result.stderr].join('\n');
  assert.equal(result.status, 0, output);
  assert.match(output, /SPEKTR_WINDOW_READY/);
  console.log('Electron открыл стартовый экран Spektr.');
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
