import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('Git keeps project files and rejects local files even after git add -f', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'spektr-git-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 3 }));
  function run(command, args) {
    const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
    if (result.error) throw result.error;
    return result;
  }

  assert.equal(run('git', ['init', '--quiet']).status, 0);
  copyFileSync(new URL('../.gitignore', import.meta.url), join(cwd, '.gitignore'));
  const ignored = [
    '.env', '.local/session.md', 'scratch.md', 'src/.codex/settings.json',
    'docs/superpowers/plans/draft.md', '.github/prompts/draft.md', 'src/debug.log',
    'src/example.sqlite', 'node_modules/vue/package.json', 'release/Spektr.exe',
  ];
  const project = [
    '.github/workflows/ci.yml', '.githooks/pre-commit', 'src/renderer/App.vue',
    'scripts/runElectron.mjs', 'tests/repository.test.js', 'README.md', 'CONTRIBUTING.md',
    'package-lock.json',
  ];
  const checked = run('git', [
    '-c', 'core.excludesFile=', 'check-ignore', '--no-index', '--', ...ignored, ...project,
  ]);
  assert.equal(checked.status, 0, checked.stderr);
  assert.deepEqual(checked.stdout.trim().split(/\r?\n/), ignored);

  const checker = fileURLToPath(new URL('../scripts/checkRepositoryFiles.mjs', import.meta.url));
  assert.equal(run(process.execPath, [checker]).status, 0);
  writeFileSync(join(cwd, '.env'), '');
  assert.equal(run('git', ['add', '-f', '--', '.env']).status, 0);
  const forced = run(process.execPath, [checker]);
  assert.equal(forced.status, 1);
  assert.match(forced.stderr, /"\.env"/);
});
