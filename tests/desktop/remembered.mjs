import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { addTestClientAccess, approvalCode } from './clientAccess.mjs';
import { ruleCatalogHandlers } from './ruleCatalogFixture.mjs';
import { matchFeedHandlers } from './matchFeedFixture.mjs';

export async function startRememberedServer() {
  const token = randomBytes(24).toString('hex');
  const proto = fileURLToPath(new URL('../../proto/spektr/v1/telegram_sessions.proto', import.meta.url));
  const { TelegramSessions } = grpc.loadPackageDefinition(loader.loadSync(proto)).spektr.v1;
  const api = new grpc.Server();
  const devices = addTestClientAccess(api, token, { approveOnPoll: true });
  let calls = 0;
  api.addService(TelegramSessions.service, {
    ...ruleCatalogHandlers(token),
    ...matchFeedHandlers(token),
    listSessions(call, done) {
      calls++;
      if (call.metadata.get('authorization')[0] !== 'Bearer ' + token) {
        return done({ code: grpc.status.UNAUTHENTICATED, details: 'Invalid token' });
      }
      done(null, { sessions: [{ accountName: 'remembered-account' }] });
    },
  });
  const http = createServer((req, res) => {
    if (req.url !== '/health') return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"ok"}');
  });
  try {
    const grpcPort = await new Promise((resolve, reject) => api.bindAsync('[::1]:0',
      grpc.ServerCredentials.createInsecure(), (error, port) => error ? reject(error) : resolve(port)));
    http.listen(0, '::1');
    await once(http, 'listening');
    return { token, httpPort: http.address().port, grpcPort, calls: () => calls,
      accessRequests: devices.requestCount, close };
  } catch (error) {
    await close();
    throw error;
  }

  async function close() {
    api.forceShutdown();
    http.closeAllConnections();
    if (http.listening) await new Promise(resolve => http.close(resolve));
  }
}

export async function checkRememberedConnection({ click, evaluate, settle }, phase) {
  if (phase === 'remember-forgotten') {
    await settle(() => document.querySelector('#open-connection')?.checkVisibility());
    const state = await evaluate(() => window.spektrTelegram.state());
    assert.equal(state.configured, false);
    assert.equal(state.ip, '');
    return;
  }

  async function openSettings() {
    await click('#app-sidebar [aria-label="Настройки"]');
    await click('#settings-tab-server');
  }
  if (phase === 'remember-connect') {
    const fill = (selector, value) => evaluate(([selector, value]) => {
      const input = document.querySelector(selector);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, [selector, value]);
    await openSettings();
    await settle(() => document.querySelector('[data-server-status]')?.dataset.serverStatus === 'disconnected');
    await fill('#server-ip', '::1');
    await fill('#server-port', process.env.SPEKTR_TEST_HTTP_PORT);
    await click('#server-advanced > summary');
    await fill('#grpc-port', process.env.SPEKTR_TEST_GRPC_PORT);
    await click('[data-server-action="connect"]');
    await settle(code => document.querySelector('#device-code')?.textContent.includes(code), approvalCode, 12000);
    await settle(() => document.querySelector('#server-connected')?.checkVisibility());
    await click('#app-sidebar [aria-label="Сессии Telegram"]');
  }

  try {
    await settle(() => document.querySelector('[data-session-targets-toggle="remembered-account"]')?.checkVisibility());
  } catch (error) {
    const context = await evaluate(async () => ({
      configured: (await window.spektrTelegram.state()).configured,
      notice: document.querySelector('main [role="alert"], main [role="status"]')?.textContent.trim(),
    }));
    throw new Error(`${phase}: ${JSON.stringify(context)}`, { cause: error });
  }
  assert.equal(await evaluate(() => !!document.querySelector('#grpc-token')), false);
  if (phase === 'remember-restore') {
    await click('#app-sidebar [aria-label="Совпадения"]');
    await settle(() => document.querySelector('#matches-order')?.value === 'priority' &&
      document.querySelector('[data-match-id]')?.dataset.matchId === '41');
    assert.deepEqual(await evaluate(() => [
      document.querySelectorAll('.match-tabs .tab-name').length,
      document.querySelector('.match-tabs .selected .tab-name').textContent,
      document.querySelector('.match-size select').value,
      document.querySelector('#matches-search').value,
    ]), [2, 'Новости', '50', 'библиотеке']);
    await click('.match-tabs .tab-name');
    await settle(() => document.querySelector('.match-size select')?.value === '25' &&
      document.querySelector('#matches-search')?.value === '' && !!document.querySelector('[data-match-id="55"]'));
    assert.deepEqual(await evaluate(async () => (await window.spektrSettings.read()).priorityAlerts), { 8: 'both' });
    await openSettings();
    await settle(() => document.querySelector('#server-connected')?.checkVisibility());
    await click('[data-server-action="disconnect"]');
    await settle(() => document.querySelector('[data-server-status]')?.dataset.serverStatus === 'disconnected');
  }
}
