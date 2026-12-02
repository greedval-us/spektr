import assert from 'node:assert/strict';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { registerDatabaseIpc } from '../src/main/database/ipc.js';
import { createDatabaseStore, DatabaseError } from '../src/main/database/store.js';

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'spektr-db-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const profile = join(dir, 'profile');
  return { dir, profile, store: createDatabaseStore(profile), file: join(dir, 'База проекта.sqlite') };
}

test('creates a portable SQLite file and restores its selected location after restart', t => {
  const { profile, store, file } = workspace(t);
  assert.deepEqual(store.read(), { status: 'none', path: null });
  assert.equal(existsSync(profile), false);
  const ready = { status: 'ready', path: file };
  assert.deepEqual(store.create(file), ready);
  assert.equal(readFileSync(file).subarray(0, 16).toString('ascii'), 'SQLite format 3\0');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA application_id').get().application_id, 0x53504b52);
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 1);
    assert.deepEqual(db.prepare('SELECT name FROM sqlite_schema').all(), []);
  } finally {
    db.close();
  }
  assert.deepEqual(readdirSync(profile), ['database-location.json']);
  assert.deepEqual(createDatabaseStore(profile).read(), ready);
});

test('creating over an existing database or an empty file leaves all bytes and the previous selection intact', t => {
  const { dir, store, file, profile } = workspace(t);
  const ready = store.create(file);
  const location = join(profile, 'database-location.json');
  const original = readFileSync(location);
  const empty = join(dir, 'existing.sqlite');
  writeFileSync(empty, '');
  for (const existing of [file, empty]) {
    const contents = readFileSync(existing);
    assert.throws(() => store.create(existing), /Файл уже существует/);
    assert.deepEqual(readFileSync(existing), contents);
  }
  assert.deepEqual(readFileSync(location), original);
  assert.deepEqual(store.read(), ready);
});

test('rejects foreign, corrupt and unsupported databases without modifying any candidate', t => {
  const { dir, store, file } = workspace(t);
  const ready = store.create(file);
  const foreign = join(dir, 'other.db');
  const db = new DatabaseSync(foreign);
  db.exec('CREATE TABLE other_app (name TEXT)');
  db.close();
  const future = join(dir, 'newer.sqlite3');
  copyFileSync(file, future);
  const newer = new DatabaseSync(future);
  newer.exec('PRAGMA user_version = 123');
  newer.close();
  const corrupt = join(dir, 'broken.sqlite');
  writeFileSync(corrupt, readFileSync(file).subarray(0, 40));
  for (const candidate of [foreign, future, corrupt]) {
    const previous = readFileSync(candidate);
    assert.throws(() => store.open(candidate), DatabaseError);
    assert.deepEqual(readFileSync(candidate), previous);
    assert.deepEqual(store.read(), ready);
  }
});

test('reports a moved or damaged database and lets the user choose its new location', t => {
  const { dir, store, file, profile } = workspace(t);
  store.create(file);
  const moved = join(dir, 'перенесена.db');
  renameSync(file, moved);
  assert.deepEqual(createDatabaseStore(profile).read(), { status: 'missing', path: file });
  assert.throws(() => store.open(file), /не найден/);
  assert.equal(existsSync(file), false);
  writeFileSync(file, 'Some other file now occupies this path');
  assert.deepEqual(store.read(), { status: 'unavailable', path: file });
  assert.deepEqual(store.open(moved), { status: 'ready', path: moved });
});

test('invalid location metadata is recoverable and reserved profile files cannot be selected as outputs', t => {
  const { store, file, profile } = workspace(t);
  mkdirSync(profile);
  const location = join(profile, 'database-location.json');
  for (const data of ['bad JSON', 'null', '{"path":"relative.sqlite"}']) {
    writeFileSync(location, data);
    assert.deepEqual(store.read(), { status: 'unavailable', path: null });
  }
  for (const reserved of [location, join(profile, 'settings.json')]) {
    assert.throws(() => store.create(reserved), DatabaseError);
  }
  assert.equal(readFileSync(location, 'utf8'), '{"path":"relative.sqlite"}');
  assert.deepEqual(store.create(file), { status: 'ready', path: file });
});

test('a profile write failure leaves a valid new database for the user to reopen', t => {
  const { store, profile, file } = workspace(t);
  writeFileSync(profile, 'profile directory is occupied');
  assert.throws(() => store.create(file), /База создана, но сохранить её путь не удалось/);
  assert.equal(readFileSync(profile, 'utf8'), 'profile directory is occupied');
  rmSync(profile);
  assert.deepEqual(store.read(), { status: 'none', path: null });
  assert.deepEqual(store.open(file), { status: 'ready', path: file });
});

test('native selection is modal, cancellation preserves state and IPC returns safe user-facing errors', async t => {
  const { dir, store, file } = workspace(t);
  const ready = store.create(file);
  const rendererUrl = 'file:///app/index.html';
  const mainFrame = { url: rendererUrl };
  const owner = { webContents: { mainFrame, isDestroyed: () => false } };
  const event = { senderFrame: mainFrame, sender: owner.webContents };
  let complete;
  const handlers = new Map();
  const dialog = {
    showOpenDialog(parent) {
      assert.equal(parent, owner);
      return new Promise(resolve => { complete = resolve; });
    },
    async showSaveDialog(parent) {
      assert.equal(parent, owner);
      return { canceled: false, filePath: file };
    },
  };
  registerDatabaseIpc({
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    rendererUrl, getWindow: () => owner, dialog, store,
  });
  const open = handlers.get('spektr:database:open');
  const create = handlers.get('spektr:database:create');
  const read = handlers.get('spektr:database:read');
  await assert.rejects(open({ ...event, senderFrame: { url: rendererUrl } }));
  assert.equal(complete, undefined);
  assert.deepEqual(await read(event), { state: ready });
  const pending = open(event);
  assert.match((await create(event)).error, /завершите выбор/);
  complete({ canceled: true, filePaths: [] });
  assert.deepEqual(await pending, { state: ready });
  const refused = await create(event);
  assert.match(refused.error, /Файл уже существует/);
  assert.equal(refused.error.includes(dir), false);
  assert.deepEqual(store.read(), ready);
  const second = open(event);
  mainFrame.url = 'file:///app/other.html';
  complete({ canceled: false, filePaths: [join(dir, 'never-opened')] });
  assert.ok((await second).error);
  assert.deepEqual(store.read(), ready);
});
