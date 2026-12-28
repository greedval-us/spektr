import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import electron from 'electron';
import { startRememberedServer } from './remembered.mjs';

const temporary = mkdtempSync(join(tmpdir(), 'spektr-desktop-'));
const fixture = fileURLToPath(new URL('./window.mjs', import.meta.url));
const env = { ...process.env, SPEKTR_DEV: '0' };
delete env.ELECTRON_RUN_AS_NODE;
const run = promisify(execFile);

async function launch(phase, profile, extraEnv = {}) {
  const args = [fixture, `--user-data-dir=${join(temporary, profile)}`, `--test-launch=${phase}`];
  if (phase === 'restart') args.push('--start-in-tray');
  // The Telegram fixture runs sessions, targets and monitoring in one window.
  const timeout = phase === 'telegram' ? 120000 : 60000;
  const result = await run(electron, args, { env: { ...env, ...extraEnv }, windowsHide: true, timeout });
  assert.match(result.stdout, /SPEKTR_WINDOW_READY/, phase);
}

const conversationOnly = process.argv.includes('--conversation');
if (conversationOnly) env.SPEKTR_TEST_CONVERSATION = '1';

try {
  if (!conversationOnly) {
    await launch('initial', 'profile');
    await launch('restart', 'profile');
    await launch('telegram', 'telegram');
  }

  const server = await startRememberedServer();
  try {
    await launch('remember-connect', 'remember', {
      SPEKTR_TEST_HTTP_PORT: String(server.httpPort),
      SPEKTR_TEST_GRPC_PORT: String(server.grpcPort),
    });
    const savedSettings = readFileSync(join(temporary, 'remember', 'settings.json'), 'utf8');
    assert.equal(savedSettings.includes(server.token), false, 'В настройках не должно быть открытого токена.');
    const beforeRestore = server.accessRequests();
    await launch('matches', 'remember');
    if (!conversationOnly) {
      await launch('remember-restore', 'remember');
      assert.equal(server.accessRequests(), beforeRestore, 'После перезапуска повторное подтверждение не требуется.');
      const beforeRestart = server.calls();
      await launch('remember-forgotten', 'remember');
      assert.equal(server.calls(), beforeRestart, 'После отключения клиент не должен обращаться к прежнему серверу.');
      assert.equal(server.accessRequests(), beforeRestore, 'После отключения автоматическая выдача доступа прекращается.');
    }
  } finally {
    await server.close();
  }
  if (conversationOnly) console.log('Electron проверил переход к сообщению, переключение на группу и проверку ссылок Telegram.');
  else console.log('Electron проверил настройки, автоподключение, сессии, группы, правила и ленту совпадений.');
} finally {
  rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
