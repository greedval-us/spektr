import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createMapRegionStore } from '../src/main/map/regions.js';
import { isMapTileKey, MAX_REGION_BYTES, planMapArea } from '../src/shared/mapArea.js';

const selection = { name: 'Центр', bounds: [0, 0, 180, 85], maxZoom: 1 };

function temporaryProfile(t) {
  const path = mkdtempSync(join(tmpdir(), 'spektr-map-regions-'));
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 3 }));
  return path;
}

test('plans both map layers and avoids tiles that only touch a selection edge', () => {
  const { bounds, maxZoom, count, tiles } = planMapArea(selection.bounds, selection.maxZoom);
  assert.deepEqual(bounds, selection.bounds);
  assert.equal(maxZoom, 1);
  assert.equal(count, 4);
  assert.deepEqual(tiles.toSorted(), [
    'terrain/0/0/0', 'terrain/1/1/0', 'vector/0/0/0', 'vector/1/1/0',
  ]);

  const detailed = planMapArea([10.001, 10.001, 10.002, 10.002], 14);
  assert.ok(detailed.tiles.some(key => key.startsWith('terrain/14/')));
  assert.ok(detailed.tiles.some(key => key.startsWith('vector/14/')));
  assert.ok(detailed.tiles.every(isMapTileKey));
});

test('does not add a tile north of an exact Mercator tile edge', () => {
  const { tiles } = planMapArea([0, 1, 2, 66.51326044311186], 2);
  assert.deepEqual(tiles.filter(key => key.startsWith('vector/2/')), ['vector/2/2/1']);
});

test('rejects invalid map selections, seam crossings and selections above the combined tile limit', () => {
  for (const [bounds, maxZoom] of [
    [[0, 10, 20, 10], 3], [[1, -91, 20, 5], 3], [[0, 0, 20, Infinity], 3],
    [[1, -5, 20, 5], 0], [[1, -5, 20, 5], 15], [[1, -5, 20, 5], 2.5],
    [[1, -5, 20, 5], '3'],
  ]) {
    assert.throws(() => planMapArea(bounds, maxZoom));
  }
  assert.throws(() => planMapArea([179, -2, -179, 2], 3), /180°/);
  assert.throws(() => planMapArea([179, -2, 181, 2], 3), /180°/);
  assert.throws(() => planMapArea([-179, -80, 179, 80], 6), /3000/);

  const polar = planMapArea([-10, 83, 10, 90], 3);
  assert.ok(polar.bounds[3] > 85 && polar.bounds[3] < 86);
  assert.ok(polar.tiles.every(isMapTileKey));
});

test('rejects malformed tile keys and out-of-range tile coordinates', () => {
  assert.equal(isMapTileKey('terrain/15/32767/32767'), true);
  for (const key of [
    'vector/01/0/0', 'vector/15/0/0', 'terrain/16/0/0', 'terrain/1/2/0',
    'vector/1/0/2', 'vector/1/-1/0', '/vector/1/0/0', 'vector/1/0/0?extra=1',
    'vector/1/0/0\n', 'coverage/1/0/0', '../../test', null,
  ]) {
    assert.equal(isMapTileKey(key), false);
  }
});

test('publishes tiles and metadata together and lets a fresh store read and remove the area', async t => {
  const profile = temporaryProfile(t);
  const progress = [];
  const store = createMapRegionStore(profile, {
    fetchTile: async key => key.startsWith('vector/') ? Uint8Array.of(1, 3, 7) : null,
  });
  const loading = store.download({ ...selection, name: '  Центр  ' }, update => {
    progress.push(update);
    assert.deepEqual(store.list(), []);
  });
  assert.deepEqual(store.list(), []);
  const region = await loading;
  assert.deepEqual(region, {
    id: region.id, name: 'Центр', bounds: selection.bounds, maxZoom: 1, bytes: 6, tileCount: 4,
  });
  assert.deepEqual(progress.at(-1), { done: 4, total: 4, bytes: 6 });
  assert.deepEqual(progress.filter(update => update.done > 0).map(update => update.done), [1, 2, 3, 4]);

  const restored = createMapRegionStore(profile, {
    fetchTile() { throw new Error('Сохранённые тайлы должны быть доступны без сети.'); },
  });
  assert.deepEqual(restored.list(), [region]);
  assert.deepEqual(restored.readTile(region.id, 'vector/1/1/0'), Uint8Array.of(1, 3, 7));
  assert.equal(restored.readTile(region.id, 'terrain/1/1/0'), null);
  assert.equal(restored.readTile(region.id, 'vector/1/0/0'), null);
  assert.equal(restored.readTile(region.id, '../../test'), null);
  assert.equal(restored.readTile('../../test', 'vector/0/0/0'), null);
  assert.equal(restored.remove('../../test'), false);
  assert.equal(restored.remove(region.id), true);
  assert.equal(restored.remove(region.id), false);
  assert.deepEqual(restored.list(), []);
  assert.equal(restored.readTile(region.id, 'vector/0/0/0'), null);
});

test('drops the staged area when a response exceeds the remaining byte limit', async t => {
  const profile = temporaryProfile(t);
  const budgets = [];
  const store = createMapRegionStore(profile, {
    async fetchTile(_key, _signal, remainingBytes) {
      budgets.push(remainingBytes);
      return budgets.length === 1 ? Uint8Array.of(1, 2) : new Uint8Array(MAX_REGION_BYTES - 1);
    },
  });
  await assert.rejects(store.download(selection), /50 МБ/);
  assert.deepEqual(budgets, [MAX_REGION_BYTES, MAX_REGION_BYTES - 2]);
  assert.deepEqual(store.list(), []);
  assert.equal(readdirSync(profile, { recursive: true }).some(path => path.includes('.sqlite')), false);
});

test('cleans abandoned SQLite stages without disturbing another store reading the profile', async t => {
  const profile = temporaryProfile(t);
  const directory = join(profile, 'map-regions');
  mkdirSync(directory);
  const abandoned = 'd8a9bf01-2e38-4ede-9787-dc02af1c0099.sqlite.partial';
  for (const file of [abandoned, abandoned + '-journal', 'notes.partial']) {
    writeFileSync(join(directory, file), 'incomplete');
  }

  const store = createMapRegionStore(profile, { fetchTile: async () => Uint8Array.of(1) });
  assert.deepEqual(readdirSync(directory), ['notes.partial']);
  const loading = store.download(selection);
  assert.deepEqual(createMapRegionStore(profile, { fetchTile: async () => null }).list(), []);
  const region = await loading;
  assert.deepEqual(store.readTile(region.id, 'vector/0/0/0'), Uint8Array.of(1));
});

test('cancels a pending download, rejects overlap and allows downloading again', async t => {
  const profile = temporaryProfile(t);
  let resolveFirst;
  let firstSignal;
  const store = createMapRegionStore(profile, {
    fetchTile(_key, signal) {
      if (firstSignal) return Promise.resolve(Uint8Array.of(9));
      firstSignal = signal;
      return new Promise(resolve => { resolveFirst = resolve; });
    },
  });
  assert.equal(store.cancel(), false);
  const loading = store.download(selection);
  await assert.rejects(store.download(selection), /уже скачивается/);
  assert.equal(store.cancel(), true);
  assert.equal(firstSignal.aborted, true);
  resolveFirst(Uint8Array.of(1));
  await assert.rejects(loading, { name: 'AbortError' });
  assert.deepEqual(store.list(), []);
  const region = await store.download(selection);
  assert.deepEqual(store.readTile(region.id, 'vector/0/0/0'), Uint8Array.of(9));
});
