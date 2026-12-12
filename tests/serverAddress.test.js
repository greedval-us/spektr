import assert from 'node:assert/strict';
import test from 'node:test';
import { createPinia, disposePinia } from 'pinia';
import { createApp, effectScope, nextTick } from 'vue';
import { desktopKey } from '../src/renderer/api/desktop.ts';
import { useServerForm } from '../src/renderer/settings/useServerForm.js';
import { useConnectionStore } from '../src/renderer/stores/connection.ts';
import { useServerEndpointStore } from '../src/renderer/stores/serverEndpoint.ts';

const access = { ip: '127.0.0.1', healthPort: 3000, port: 50051, tls: false, configured: true };
const health = { endpoint: { ip: access.ip, port: access.healthPort }, status: 'connected' };

function setup(t, initialAccess = access) {
  const calls = [];
  const server = {
    async read() { calls.push('read'); return health; },
    async connect(address) { calls.push(address); return health; },
  };
  const pinia = createPinia();
  const app = createApp({}).provide(desktopKey, { server, connection: { state: async () => access } }).use(pinia);
  const connection = useConnectionStore(pinia);
  connection.access = initialAccess;
  useServerEndpointStore(pinia).health = health;
  const scope = effectScope();
  const form = scope.run(() => app.runWithContext(useServerForm));
  t.after(() => { scope.stop(); disposePinia(pinia); });
  return { connection, form, calls };
}

test('stale access from a different HTTP endpoint cannot confirm the form or its approval code', async t => {
  for (const changed of [{ ip: '127.0.0.2' }, { healthPort: 3001 }]) {
    const { form, calls } = setup(t, { ...access, ...changed, approvalCode: 'old' });
    assert.equal(form.sameEndpoint.value, false);
    assert.equal(form.status.value, 'modified');
    await form.submit();
    assert.deepEqual(calls, [{ ip: access.ip, port: access.healthPort, grpcPort: access.port, tls: access.tls }]);
    assert.equal(form.sameEndpoint.value, true);
    await form.submit();
    assert.equal(calls.at(-1), 'read');
  }
});

test('the server form compares all four address fields and ignores unrelated transport updates', async t => {
  const { form, connection } = setup(t);
  for (const [field, alternative] of [['ip', '127.0.0.2'], ['port', 3001], ['grpcPort', 50052], ['tls', true]]) {
    const old = form[field].value;
    form[field].value = alternative;
    assert.equal(form.sameEndpoint.value, false, field);
    form[field].value = old;
    assert.equal(form.sameEndpoint.value, true, field);
  }
  connection.access = { ...access, healthPort: 3001, port: 50052, tls: true };
  await nextTick();
  assert.equal(form.sameEndpoint.value, false);
  assert.equal(form.grpcPort.value, access.port);
  assert.equal(form.tls.value, access.tls);
});
