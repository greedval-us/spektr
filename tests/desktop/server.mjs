import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';

export async function checkServer({ click, evaluate, settle }, launch) {
  const connect = 'button[data-server-action="connect"]';
  const waitForStatus = value => settle(expected =>
    document.querySelector('[data-server-status]')?.dataset.serverStatus === expected, value);
  await click('#settings-tab-server');
  if (launch === 'restart') {
    await waitForStatus('unreachable');
    assert.equal(await evaluate(() => document.querySelector('#server-ip').value), '127.0.0.1');
    await click('button[data-server-action="disconnect"]');
    await waitForStatus('disconnected');
  } else {
    await waitForStatus('disconnected');
    let ready = true;
    const server = createServer((request, response) => {
      if (request.url !== '/health' || request.method !== 'GET') return response.writeHead(404).end();
      response.writeHead(ready ? 200 : 503, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ status: ready ? 'ok' : 'database_unavailable' }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      await evaluate(port => {
        for (const [id, value] of [['server-ip', '127.0.0.1'], ['server-port', port], ['grpc-port', port]]) {
          const input = document.getElementById(id);
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, server.address().port);
      await click(connect);
      await waitForStatus('connected');
      ready = false;
      await click(connect);
      await waitForStatus('database_unavailable');
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }
  await click('#settings-tab-general');
}
