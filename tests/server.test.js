import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSettingsStore } from '../src/main/settings/store.js';
import { createServerConnection } from '../src/main/connection/connection.js';
import { registerServerIpc } from '../src/main/connection/ipc.js';
import { isLoopbackAddress } from '../src/shared/config/network.js';
import { isLoopback } from '../src/main/connection/endpoint.js';

test('settings and the transport agree on local IPv4 and IPv6 addresses', () => {
  for (const check of [isLoopbackAddress, isLoopback]) {
    for (const ip of ['127.0.0.1', '127.255.12.9', '::1', '0:0:0::1', '0:0:0:0:0:0:0:1']) {
      assert.equal(check(ip), true, ip);
    }
    for (const ip of ['', '127.1', '127.01.0.1', '127.0.0.256', '127.example.com', '127.0.0.1/', '::1%lo', '::2', '::ffff:127.0.0.1']) {
      assert.equal(check(ip), false, ip);
    }
  }
});

function profile(t) {
  const directory = mkdtempSync(join(tmpdir(), 'spektr-connection-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

async function listen(t, handler, ip = '127.0.0.1') {
  const server = createServer(handler);
  server.listen(0, ip);
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    if (server.listening) return new Promise(resolve => server.close(resolve));
  });
  return { server, endpoint: { ip, port: server.address().port } };
}

test('connect, restart, PostgreSQL outage and disconnect use the selected server and preserve other settings', async t => {
  const requests = [];
  let available = true;
  const { endpoint } = await listen(t, (request, response) => {
    requests.push([request.method, request.url]);
    response.writeHead(available ? 200 : 503, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ status: available ? 'ok' : 'database_unavailable' }));
  });
  const directory = profile(t);
  const file = join(directory, 'settings.json');
  writeFileSync(file, JSON.stringify({ theme: 'dark', futureField: 42 }));
  const store = createSettingsStore(directory);
  const connection = createServerConnection(store);
  const offline = { endpoint: null, status: 'disconnected' };
  assert.deepEqual(await connection.read(), offline);
  assert.deepEqual(await connection.connect(endpoint), { endpoint, status: 'connected' });
  store.set('hidden', true);
  available = false;
  const reopened = createServerConnection(createSettingsStore(directory));
  assert.deepEqual(await reopened.read(), { endpoint, status: 'database_unavailable' });
  assert.deepEqual(await reopened.disconnect(), offline);
  assert.deepEqual(await connection.read(), offline);
  assert.deepEqual(requests, [['GET', '/health'], ['GET', '/health']]);
  assert.equal(store.read().theme, 'dark');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).futureField, 42);
});

test('invalid endpoints cannot replace the saved IP and port', async t => {
  const { endpoint } = await listen(t, (_request, response) => response.end('{"status":"ok"}'));
  const directory = profile(t);
  const connection = createServerConnection(createSettingsStore(directory));
  await connection.connect(endpoint);
  const file = join(directory, 'settings.json');
  const saved = readFileSync(file, 'utf8');
  for (const ip of [null, '', 'localhost', '127.1', '256.1.1.1', 'http://127.0.0.1/', '127.0.0.1:3000']) {
    await assert.rejects(connection.connect({ ...endpoint, ip }), /IP/);
  }
  for (const port of [null, '', 0, 65536, 2.5, '80/tcp']) {
    await assert.rejects(connection.connect({ ...endpoint, port }), /порт/i);
  }
  assert.equal(readFileSync(file, 'utf8'), saved);
});

test('wrong services and redirects are rejected, a closed port remains available for retry', async t => {
  let send;
  const paths = [];
  const { endpoint, server } = await listen(t, (request, response) => {
    paths.push(request.url);
    send(response);
  });
  const connection = createServerConnection(createSettingsStore(profile(t)));
  for (const reply of [
    response => response.end('<html>OK</html>'),
    response => response.end('{"status":"online"}'),
    response => response.writeHead(503).end('{"status":"ok"}'),
    response => response.writeHead(302, { Location: '/redirected' }).end(),
    response => response.end(' '.repeat(16384) + '{"status":"ok"}'),
  ]) {
    send = reply;
    assert.deepEqual(await connection.connect(endpoint), { endpoint, status: 'invalid_response' });
  }
  assert.ok(paths.every(path => path === '/health'));
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  assert.deepEqual(await connection.read(), { endpoint, status: 'unreachable' });
});

test('IPv6 loopback is accepted as a server address', async t => {
  const { endpoint } = await listen(t, (_request, response) => response.end('{"status":"ok"}'), '::1');
  const connection = createServerConnection(createSettingsStore(profile(t)));
  assert.deepEqual(await connection.connect(endpoint), { endpoint, status: 'connected' });
});

test('a server that stops sending its health response times out', async t => {
  const { endpoint } = await listen(t, (_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.write('{');
  });
  const connection = createServerConnection(createSettingsStore(profile(t)));
  assert.deepEqual(await connection.connect(endpoint), { endpoint, status: 'unreachable' });
});

test('only the main document can select a server or check its address', async t => {
  const rendererUrl = 'file:///app/index.html';
  const mainFrame = { url: rendererUrl };
  const contents = { mainFrame, isDestroyed: () => false };
  const event = { sender: contents, senderFrame: mainFrame };
  const handlers = new Map();
  registerServerIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    getContents: () => contents, rendererUrl,
    connection: createServerConnection(createSettingsStore(profile(t))),
  });
  for (const call of handlers.values()) {
    await assert.rejects(call({ sender: contents, senderFrame: { url: rendererUrl } }), /главному окну/);
    await assert.rejects(call({ ...event, sender: {} }), /главному окну/);
  }
  assert.match((await handlers.get('spektr:server:connect')(event, { ip: 'localhost', port: 3000 })).error, /IP/);
  assert.deepEqual((await handlers.get('spektr:server:read')(event)).state, { endpoint: null, status: 'disconnected' });
});
