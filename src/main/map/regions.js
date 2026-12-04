import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isMapTileKey, MapRegionError, MAX_REGION_BYTES, planMapArea } from '../../shared/mapArea.js';

const idPattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
const fileExtension = '.sqlite';
const partialExtension = '.partial';
const activeStages = new Set();

export function isMapRegionId(id) {
  return typeof id === 'string' && idPattern.test(id);
}

function withRegionFile(file, read) {
  let database;
  try {
    if (!lstatSync(file).isFile()) return null;
    database = new DatabaseSync(file, { readOnly: true });
    return read(database);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ERR_SQLITE_ERROR') return null;
    throw error;
  } finally {
    database?.close();
  }
}

function entries(directory) {
  try {
    return readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function removeStage(file) {
  try {
    rmSync(file, { force: true });
  } catch {
    // Try again on a later launch if another process has locked the file.
  }
}

function readRegion(database, id) {
  const row = database.prepare('SELECT name, west, south, east, north, max_zoom, bytes, tile_count FROM region').get();
  if (!row) return null;
  return {
    id,
    name: row.name,
    bounds: [row.west, row.south, row.east, row.north],
    maxZoom: row.max_zoom,
    bytes: row.bytes,
    tileCount: row.tile_count,
  };
}

async function writeRegion(file, region, tiles, fetchTile, signal, onProgress) {
  const database = new DatabaseSync(file);
  try {
    database.exec(`
      BEGIN;
      CREATE TABLE region (
        name TEXT NOT NULL, west REAL NOT NULL, south REAL NOT NULL, east REAL NOT NULL, north REAL NOT NULL,
        max_zoom INTEGER NOT NULL, bytes INTEGER NOT NULL, tile_count INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE tiles (key TEXT PRIMARY KEY, body BLOB NOT NULL) WITHOUT ROWID, STRICT;
    `);
    const insertTile = database.prepare('INSERT INTO tiles (key, body) VALUES (?, ?)');
    let done = 0;
    onProgress({ done, total: tiles.length, bytes: region.bytes });
    for (const key of tiles) {
      signal.throwIfAborted();
      const body = await fetchTile(key, signal, MAX_REGION_BYTES - region.bytes);
      signal.throwIfAborted();
      if (body !== null) {
        if (!(body instanceof Uint8Array)) throw new MapRegionError('Сервер вернул некорректный тайл карты.');
        region.bytes += body.byteLength;
        if (region.bytes > MAX_REGION_BYTES) {
          throw new MapRegionError('Размер участка превышает 50 МБ. Уменьшите область или детализацию.');
        }
        insertTile.run(key, body);
      }
      done += 1;
      onProgress({ done, total: tiles.length, bytes: region.bytes });
    }
    signal.throwIfAborted();
    database.prepare('INSERT INTO region VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      region.name, ...region.bounds, region.maxZoom, region.bytes, region.tileCount,
    );
    database.exec('COMMIT;');
  } finally {
    database.close();
  }
}

export function createMapRegionStore(profile, { fetchTile }) {
  const directory = join(profile, 'map-regions');
  const regionFile = id => join(directory, `${id}${fileExtension}`);
  let activeDownload;

  // The desktop app holds the single-instance lock for its profile. Files from
  // an interrupted process can be discarded independently of published areas.
  try {
    for (const entry of entries(directory)) {
      const id = entry.name.split(fileExtension)[0];
      if (!entry.isFile() || !isMapRegionId(id)) continue;
      const staged = regionFile(id) + partialExtension;
      if (activeStages.has(staged)) continue;
      for (const suffix of ['', '-journal']) {
        if (entry.name === `${id}${fileExtension}${partialExtension}${suffix}`) {
          removeStage(staged + suffix);
        }
      }
    }
  } catch {
    // A problem in the map cache should not prevent opening the application.
  }

  function list() {
    const regions = [];
    for (const entry of entries(directory)) {
      if (!entry.isFile() || !entry.name.endsWith(fileExtension)) continue;
      const id = entry.name.slice(0, -fileExtension.length);
      if (!isMapRegionId(id)) continue;
      const region = withRegionFile(regionFile(id), database => readRegion(database, id));
      if (region) regions.push(region);
    }
    return regions.sort((left, right) => left.name.localeCompare(right.name, 'ru'));
  }

  async function download(selection, onProgress = () => {}) {
    if (activeDownload) throw new MapRegionError('Другой участок уже скачивается.');
    const name = typeof selection?.name === 'string' ? selection.name.trim() : '';
    if (name.length === 0 || name.length > 120) {
      throw new MapRegionError('Введите название участка длиной от 1 до 120 символов.');
    }
    const { bounds, maxZoom, tiles } = planMapArea(selection.bounds, selection.maxZoom);
    const region = { id: randomUUID(), name, bounds, maxZoom, bytes: 0, tileCount: tiles.length };
    const file = regionFile(region.id);
    const staged = file + partialExtension;
    const controller = new AbortController();
    activeDownload = controller;
    activeStages.add(staged);

    try {
      mkdirSync(directory, { recursive: true });
      writeFileSync(staged, '', { flag: 'wx', mode: 0o600 });
      await writeRegion(staged, region, tiles, fetchTile, controller.signal, onProgress);
      controller.signal.throwIfAborted();
      renameSync(staged, file);
      return region;
    } catch (error) {
      controller.signal.throwIfAborted();
      throw error;
    } finally {
      activeDownload = undefined;
      activeStages.delete(staged);
      removeStage(staged);
      removeStage(staged + '-journal');
    }
  }

  function cancel() {
    if (!activeDownload || activeDownload.signal.aborted) return false;
    activeDownload.abort(new DOMException('Скачивание участка отменено.', 'AbortError'));
    return true;
  }

  function readTile(id, key) {
    if (!isMapRegionId(id) || !isMapTileKey(key)) return null;
    return withRegionFile(regionFile(id), database => (
      database.prepare('SELECT body FROM tiles WHERE key = ?').get(key)?.body ?? null
    ));
  }

  function remove(id) {
    if (!isMapRegionId(id)) return false;
    try {
      rmSync(regionFile(id));
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }

  return { list, download, cancel, readTile, remove };
}
