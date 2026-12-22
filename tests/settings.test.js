import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSettingsStore } from '../src/main/settings/store.js';
import { createServerProfile } from '../src/main/settings/serverProfile.js';
import { WindowsLoginItem } from '../src/main/settings/loginItem.js';
import { registerSettingsIpc } from '../src/main/settings/ipc.js';
import { DEFAULT_GRPC_PORT } from '../src/shared/config/network.js';

const defaults = {
  priorityAlerts: {}, matchOrder: { sortBy: '', ascending: false },
  visualStyle: 'standard', theme: 'system', hidden: false, priorityColors: {}, fontFamily: 'system', fontSize: 'standard', palette: 'blue',
};

function profile(t) {
  const dir = mkdtempSync(join(tmpdir(), 'spektr-settings-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return { dir, file: join(dir, 'settings.json') };
}

// Each opaque handle can only be opened by the same test keyring.
function keyring() {
  const entries = new Map();
  return {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString(value) {
      const handle = 'handle-' + entries.size;
      entries.set(handle, value);
      return Buffer.from(handle);
    },
    decryptString(bytes) {
      const value = entries.get(bytes.toString());
      if (value === undefined) throw new Error('Cannot decrypt this value');
      return value;
    },
  };
}

test('a restart restores the verified connection only for its original HTTP endpoint', t => {
  const { dir, file } = profile(t);
  const vault = keyring();
  const endpoint = { ip: '127.0.0.1', port: 3000 };
  const credentials = { ip: endpoint.ip, healthPort: endpoint.port, port: 50123, tls: false, token: 'test-credential-A' };
  const store = createSettingsStore(dir, vault);
  writeFileSync(file, JSON.stringify({ serverEndpoint: endpoint, theme: 'dark', future: 42 }));
  assert.equal(store.readServerCredentials(), null);
  store.saveServerCredentials(credentials);
  store.saveServerEndpoint({ ...endpoint });
  store.set('hidden', true);
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(typeof saved.serverCredentials, 'string');
  assert.ok(!JSON.stringify(saved).includes(credentials.token));
  assert.ok(!JSON.stringify(saved).includes(String(credentials.port)));
  assert.equal(saved.future, 42);
  assert.deepEqual(store.read(), { ...defaults, theme: 'dark', hidden: true });
  assert.deepEqual(createSettingsStore(dir, vault).readServerCredentials(), credentials);
  for (const next of [{ ...endpoint, ip: '127.0.0.2' }, { ...endpoint, port: 3001 }, null]) {
    store.saveServerEndpoint(next);
    assert.deepEqual(store.readServerEndpoint(), next);
    assert.ok(!Object.hasOwn(JSON.parse(readFileSync(file, 'utf8')), 'serverCredentials'));
    assert.equal(store.readServerCredentials(), null);
    assert.throws(() => store.saveServerCredentials(credentials));
    // A stale encrypted record copied alongside another address must not restore access.
    writeFileSync(file, JSON.stringify({ ...saved, serverEndpoint: next }));
    assert.equal(store.readServerCredentials(), null);
    store.saveServerEndpoint(endpoint);
    assert.equal(store.readServerCredentials(), null);
    store.saveServerCredentials(credentials);
  }
  store.clearServerCredentials();
  assert.equal(store.readServerCredentials(), null);
  assert.deepEqual(store.readServerEndpoint(), endpoint);
});

test('a profile moved to a different keyring cannot recover or overwrite a pending approval proof on read', t => {
  const { dir, file } = profile(t);
  const proof = 'ab'.repeat(32);
  const original = createSettingsStore(dir, keyring());
  original.saveEnrollmentProof(proof);
  const saved = readFileSync(file, 'utf8');
  assert.equal(saved.includes(proof), false);
  assert.equal(createSettingsStore(dir, keyring()).readEnrollmentProof(), null);
  assert.equal(readFileSync(file, 'utf8'), saved);
  assert.equal(original.readEnrollmentProof(), proof);
});

test('a locked keyring, unreadable credentials and failed writes never store a plaintext token', t => {
  const { dir, file } = profile(t);
  const endpoint = { ip: '::1', port: 3000 };
  const vault = keyring();
  const store = createSettingsStore(dir, vault);
  const credentials = { ip: '::1', healthPort: 3000, port: 50123, tls: true, token: 'test-credential-B' };
  store.saveServerEndpoint(endpoint);
  store.saveServerCredentials(credentials);
  const saved = readFileSync(file, 'utf8');
  const locked = createSettingsStore(dir, { ...vault, isEncryptionAvailable: () => false });
  assert.equal(locked.readServerCredentials(), null);
  assert.throws(() => locked.saveServerCredentials(credentials));
  assert.equal(readFileSync(file, 'utf8'), saved);
  assert.equal(createSettingsStore(dir, keyring()).readServerCredentials(), null);
  const broken = createSettingsStore(dir, { ...vault, encryptString() { throw new Error('Keyring failure'); } });
  assert.throws(() => broken.saveServerCredentials({ ...credentials, token: 'replacement-token' }));
  assert.equal(readFileSync(file, 'utf8'), saved);
  for (const corrupted of ['%%%', null, 42, vault.encryptString('null').toString('base64')]) {
    writeFileSync(file, JSON.stringify({ ...JSON.parse(saved), serverCredentials: corrupted }));
    assert.equal(store.readServerCredentials(), null);
  }
  store.saveServerCredentials(credentials);
  assert.deepEqual(store.readServerCredentials(), credentials);
  store.clearServerCredentials();
  assert.equal(store.readServerCredentials(), null);
});

test('a fresh profile starts with system colours and an expanded, visible menu', t => {
  assert.deepEqual(createSettingsStore(profile(t).dir).read(), defaults);
});

test('the connection target follows endpoint and transport changes without exposing secrets', t => {
  const { dir } = profile(t);
  const store = createSettingsStore(dir, keyring());
  const endpoint = { ip: '127.0.0.1', port: 3000 };
  const transport = { port: 50123, tls: false };
  const target = { ip: endpoint.ip, healthPort: endpoint.port, ...transport };
  const proof = 'ab'.repeat(32);

  assert.equal(store.readServerTarget(), null);
  store.saveServerEndpoint(endpoint, transport);
  store.saveEnrollmentProof(proof);
  assert.deepEqual(store.readServerTarget(), target);
  assert.equal(store.readEnrollmentProof(), proof);
  store.saveServerCredentials({ ...target, token: 'test-device' });
  assert.equal(store.readEnrollmentProof(), null);
  assert.deepEqual(store.readServerTarget(), target);
  store.saveServerEndpoint(endpoint, { ...transport });
  assert.equal(store.readServerCredentials().token, 'test-device');

  store.clearServerCredentials();
  assert.equal(store.readServerCredentials(), null);
  assert.deepEqual(store.readServerTarget(), target);
  store.saveEnrollmentProof(proof);
  store.saveServerEndpoint(endpoint, { ...transport, tls: true });
  assert.equal(store.readEnrollmentProof(), null);
  assert.deepEqual(store.readServerTarget(), { ...target, tls: true });
  store.saveServerEndpoint({ ip: '192.0.2.1', port: 3001 });
  assert.deepEqual(store.readServerTarget(), { ip: '192.0.2.1', healthPort: 3001, port: 50051, tls: true });
  store.saveServerEndpoint(null);
  assert.equal(store.readServerTarget(), null);
});

for (const [field, changed] of Object.entries({ ip: '127.0.0.2', healthPort: 3001, port: 50124, tls: true })) {
  test(`changing only ${field} invalidates the encrypted connection and pending approval once`, t => {
    const { dir, file } = profile(t);
    const vault = keyring();
    const decrypt = t.mock.method(vault, 'decryptString');
    const store = createSettingsStore(dir, vault);
    const target = { ip: '127.0.0.1', healthPort: 3000, port: 50123, tls: false };
    store.saveServerEndpoint({ ip: target.ip, port: target.healthPort }, target);
    store.saveServerCredentials({ ...target, token: 'private' });
    store.saveEnrollmentProof('ab'.repeat(32));
    const before = store.serverEndpointRevision();
    const next = { ...target, [field]: changed };
    const address = { ip: next.ip, port: next.healthPort };
    store.saveServerEndpoint(address, next);
    assert.equal(decrypt.mock.callCount(), field === 'ip' || field === 'healthPort' ? 0 : 1);
    assert.equal(store.serverEndpointRevision(), before + 1);
    assert.deepEqual(store.readServerTarget(), next);
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    assert.deepEqual(saved.serverTransport, { port: next.port, tls: next.tls });
    assert.ok(!Object.hasOwn(saved, 'serverCredentials'));
    assert.ok(!Object.hasOwn(saved, 'enrollmentProof'));
    store.saveServerEndpoint(address, next);
    assert.equal(store.serverEndpointRevision(), before + 1);
  });
}

test('legacy HTTP-only profiles keep the pending approval when explicitly saving their default transport', t => {
  for (const [ip, tls] of [['127.0.0.1', false], ['192.0.2.1', true]]) {
    const { dir, file } = profile(t);
    const endpoint = { ip, port: 3000 };
    const vault = keyring();
    const proof = 'ab'.repeat(32);
    writeFileSync(file, JSON.stringify({ serverEndpoint: endpoint, future: true }));
    createSettingsStore(dir, vault).saveEnrollmentProof(proof);
    const store = createSettingsStore(dir, vault);
    const previous = store.readServerTarget();
    store.saveServerEndpoint(endpoint, { port: DEFAULT_GRPC_PORT, tls });
    assert.deepEqual(store.readServerTarget(), previous);
    assert.equal(store.readEnrollmentProof(), proof);
    assert.equal(store.serverEndpointRevision(), 0);
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).future, true);
  }
});

test('saving the HTTP address alone preserves encrypted custom transport, even when locked', t => {
  const { dir, file } = profile(t);
  const endpoint = { ip: '127.0.0.1', port: 3000 };
  const credentials = { ip: endpoint.ip, healthPort: endpoint.port, port: 50123, tls: true, token: 'private' };
  const store = createSettingsStore(dir, keyring());
  store.saveServerEndpoint(endpoint);
  store.saveServerCredentials(credentials);
  const locked = createSettingsStore(dir);
  locked.saveServerEndpoint(endpoint);
  assert.equal(locked.serverEndpointRevision(), 0);
  assert.deepEqual(store.readServerCredentials(), credentials);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).serverTransport, undefined);
  locked.saveServerEndpoint(endpoint, { port: DEFAULT_GRPC_PORT, tls: false });
  assert.equal(locked.serverEndpointRevision(), 1);
  assert.equal(store.readServerCredentials(), null);
});

test('a failed save neither changes the loaded settings nor increments the revision', () => {
  const data = Object.freeze({ serverEndpoint: { ip: '127.0.0.1', port: 3000 }, enrollmentProof: 'sealed' });
  const store = createServerProfile({ read: () => data, write() { throw new Error('failed write'); } });
  assert.throws(() => store.saveServerEndpoint(null), /failed write/);
  assert.equal(store.serverEndpointRevision(), 0);
  assert.deepEqual(store.readServerEndpoint(), data.serverEndpoint);
});

test('bad JSON and non-object files recover when the user saves a setting', t => {
  const { dir, file } = profile(t);
  for (const contents of ['{broken', 'null', '[]', '42']) {
    writeFileSync(file, contents);
    const store = createSettingsStore(dir);
    assert.deepEqual(store.read(), defaults);
    store.set('hidden', true);
    assert.deepEqual(createSettingsStore(dir).read(), { ...defaults, hidden: true });
  }
});

test('older profiles keep their theme and visibility when compact mode is retired', t => {
  const { dir, file } = profile(t);
  writeFileSync(file, JSON.stringify({ theme: 'dark', hidden: true, collapsed: true }));
  const store = createSettingsStore(dir);
  assert.deepEqual(store.read(), { ...defaults, theme: 'dark', hidden: true });
  assert.deepEqual(store.set('hidden', false), { ...defaults, theme: 'dark' });
});

test('file fields are validated independently', t => {
  const { dir, file } = profile(t);
  writeFileSync(file, JSON.stringify({ theme: 'unknown', hidden: true }));
  assert.deepEqual(createSettingsStore(dir).read(), { ...defaults, hidden: true });
  writeFileSync(file, JSON.stringify({ theme: 'dark', hidden: 'true', collapsed: 1 }));
  assert.deepEqual(createSettingsStore(dir).read(), { ...defaults, theme: 'dark' });
});

test('editing the menu preserves a theme value introduced by a newer version', t => {
  const { dir, file } = profile(t);
  writeFileSync(file, JSON.stringify({ theme: 'sepia' }));
  const store = createSettingsStore(dir);
  assert.deepEqual(store.set('hidden', true), { ...defaults, hidden: true });
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).theme, 'sepia');
});

test('successive changes survive restart while preserving unrelated fields on disk', t => {
  const { dir, file } = profile(t);
  writeFileSync(file, JSON.stringify({ future: { enabled: true } }));
  const store = createSettingsStore(dir);
  store.set('theme', 'light');
  store.set('hidden', true);
  const saved = store.set('theme', 'dark');
  assert.deepEqual(saved, { ...defaults, theme: 'dark', hidden: true });
  assert.deepEqual(createSettingsStore(dir).read(), saved);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).future, { enabled: true });
  assert.deepEqual(store.set('hidden', false), { ...defaults, theme: 'dark' });
});

test('appearance choices persist independently and unknown values fall back per field', t => {
  const { dir, file } = profile(t);
  const store = createSettingsStore(dir);
  store.set('fontFamily', 'georgia');
  store.set('fontSize', 'large');
  store.set('palette', 'teal');
  store.set('visualStyle', 'witcher');
  const saved = { ...defaults, visualStyle: 'witcher', fontFamily: 'georgia', fontSize: 'large', palette: 'teal' };
  assert.deepEqual(createSettingsStore(dir).read(), saved);
  writeFileSync(file, JSON.stringify({ ...saved, visualStyle: 'unknown', palette: 'future-palette', fontSize: 16 }));
  assert.deepEqual(store.read(), { ...defaults, fontFamily: 'georgia' });
  store.set('fontFamily', 'arial');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).palette, 'future-palette');
});

test('unsupported settings and invalid types cannot overwrite the file', t => {
  const { dir, file } = profile(t);
  const store = createSettingsStore(dir);
  store.set('theme', 'dark');
  const previous = readFileSync(file, 'utf8');
  for (const [key, value] of [
    ['theme', 'blue'], ['theme', null], ['collapsed', true], ['hidden', 0], ['other', true],
    ['visualStyle', 'unknown'], ['fontSize', 32], ['fontFamily', 'external'], ['palette', '#000'], ['databasePath', 'file'],
    ['constructor', 'blue'], ['__proto__', true],
  ]) {
    assert.throws(() => store.set(key, value));
  }
  assert.equal(readFileSync(file, 'utf8'), previous);
});

test('an unwritable profile reports the failure and allows retry after repair', t => {
  const dir = join(profile(t).dir, 'profile');
  writeFileSync(dir, 'This file occupies the profile path.');
  const store = createSettingsStore(dir);
  assert.throws(() => store.set('theme', 'light'));
  rmSync(dir);
  assert.deepEqual(store.set('theme', 'light'), { ...defaults, theme: 'light' });
  assert.deepEqual(createSettingsStore(dir).read(), { ...defaults, theme: 'light' });
});

test('only the current window and its own top-level app document can access settings', t => {
  const rendererUrl = 'file:///app/build/renderer/index.html';
  const mainFrame = { url: rendererUrl };
  const contents = { mainFrame, isDestroyed: () => false };
  const event = { sender: contents, senderFrame: mainFrame };
  const handlers = new Map();
  const nativeTheme = { themeSource: 'system' };
  const store = createSettingsStore(profile(t).dir);
  registerSettingsIpc({
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    getContents: () => contents, rendererUrl, store, nativeTheme,
  });
  const read = handlers.get('spektr:settings:read');
  const set = handlers.get('spektr:settings:set');
  const startup = handlers.get('spektr:settings:startup');
  assert.throws(() => startup(event, { path: 'external' }), TypeError);
  assert.deepEqual(startup(event), { supported: false, enabled: false });
  assert.deepEqual(read(event), defaults);
  assert.deepEqual(set(event, 'theme', 'dark'), { ...defaults, theme: 'dark' });
  assert.equal(nativeTheme.themeSource, 'dark');
  for (const other of [
    { ...event, sender: {} }, { ...event, senderFrame: { url: rendererUrl } },
    { ...event, senderFrame: null },
  ]) {
    assert.throws(() => startup(other, true));
    assert.throws(() => read(other));
    assert.throws(() => set(other, 'theme', 'light'));
  }
  mainFrame.url = 'file:///app/other.html';
  assert.throws(() => read(event));
  assert.throws(() => set(event, 'theme', 'light'));
  assert.equal(nativeTheme.themeSource, 'dark');
  assert.equal(store.read().theme, 'dark');
});

test('priority colors survive restart and accept only canonical rule priorities and hex colors', t => {
  const { dir } = profile(t);
  const store = createSettingsStore(dir);
  const colors = { 0: '#000000', 2147483647: '#AB12ef' };
  store.set('priorityColors', colors);
  assert.deepEqual(createSettingsStore(dir).read().priorityColors, colors);
  for (const invalid of [[], null, { '01': '#123456' }, { 2147483648: '#123456' }, { 1: 'var(--accent)' }]) {
    assert.throws(() => store.set('priorityColors', invalid), TypeError);
  }
  assert.deepEqual(store.set('priorityColors', {}).priorityColors, {});
});

test('Windows startup uses a stable executable, fixed arguments and the actual OS state', () => {
  for (const [isPackaged, portable, path, args] of [
    [true, '', process.execPath, ['--start-in-tray']],
    [true, 'D:/Apps/Spektr.exe', 'D:/Apps/Spektr.exe', ['--start-in-tray']],
    [false, '', process.execPath, ['"D:/Source Code/Spektr"', '--start-in-tray']],
  ]) {
    let saved;
    let allowed = true;
    const item = new WindowsLoginItem({
      isPackaged, getAppPath: () => 'D:/Source Code/Spektr',
      setLoginItemSettings(options) { saved = options; },
      getLoginItemSettings(options) {
        assert.deepEqual(options, { path, args });
        return { openAtLogin: !!saved?.openAtLogin, executableWillLaunchAtLogin: allowed };
      },
    }, portable);
    assert.equal(item.read(), false);
    assert.equal(saved, undefined);
    assert.equal(item.set(true), true);
    assert.deepEqual(saved, { path, args, name: 'com.greedval.spektr', enabled: true, openAtLogin: true });
    allowed = false;
    assert.equal(item.read(), false);
    assert.equal(item.set(false), false);
    assert.equal(saved.openAtLogin, false);
  }
});
