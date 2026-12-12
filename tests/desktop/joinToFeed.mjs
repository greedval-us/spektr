import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import electron from 'electron';
import { validServerToken } from '../../src/main/connection/endpoint.js';
import { isValidPort } from '../../src/shared/config/network.js';

// The companion spektr-server integration test owns the gRPC port, database and expected message.
const port = Number(process.env.SPEKTR_FLOW_GRPC_PORT);
assert.ok(isValidPort(port), 'Set SPEKTR_FLOW_GRPC_PORT to the test server port.');
assert.ok(validServerToken(process.env.SPEKTR_FLOW_TOKEN), 'Set SPEKTR_FLOW_TOKEN to the test bearer.');
const expected = JSON.parse(process.env.SPEKTR_FLOW_EXPECTED ?? '{}');
assert.ok(typeof expected.text === 'string' && expected.text.length, 'Set the expected message text.');
assert.ok(typeof expected.matchedText === 'string' && expected.matchedText.length, 'Set the expected highlight.');

const profile = await mkdtemp(join(tmpdir(), 'spektr-join-to-feed-'));
const health = createServer((req, res) => {
  if (req.url !== '/health') return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"ok"}');
});
try {
  health.listen(0, '127.0.0.1');
  await once(health, 'listening');
  const env = { ...process.env, SPEKTR_DEV: '0', SPEKTR_FLOW_HEALTH_PORT: String(health.address().port) };
  delete env.ELECTRON_RUN_AS_NODE;
  const fixture = fileURLToPath(new URL('./window.mjs', import.meta.url));
  const { stdout } = await promisify(execFile)(electron,
    [fixture, `--user-data-dir=${profile}`, '--test-launch=join-to-feed'], { env, windowsHide: true, timeout: 90000 });
  assert.match(stdout, /SPEKTR_WINDOW_READY/);
  process.stdout.write(stdout);
} finally {
  health.closeAllConnections();
  if (health.listening) await new Promise(resolve => health.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
