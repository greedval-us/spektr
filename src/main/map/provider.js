import { isMapTileKey } from '../../shared/mapArea.js';

const tileLimit = 4 * 1024 * 1024;
const vectorBase = 'https://tiles.openfreemap.org/planet/latest/';
const terrainBase = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';

export class MapProviderError extends Error {}

export function createMapTileFetcher(userAgent, request = globalThis.fetch) {
  return async function fetchTile(key, signal, remainingBytes = tileLimit) {
    if (!isMapTileKey(key)) throw new TypeError('Недопустимый фрагмент карты.');
    const [kind, ...coordinates] = key.split('/');
    const terrain = kind === 'terrain';
    const url = (terrain ? terrainBase : vectorBase) + coordinates.join('/') + (terrain ? '.png' : '.pbf');
    const budget = Math.min(tileLimit, remainingBytes);
    const timeout = AbortSignal.timeout(15_000);
    const response = await request(url, {
      headers: { 'User-Agent': userAgent },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      redirect: 'error',
    }).catch(() => {
      if (signal?.aborted) throw signal.reason;
      throw new MapProviderError('Нет связи с источником карты.');
    });
    if (response.status === 204 || (terrain && response.status === 404)) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      const message = response.status === 429 ? 'Источник временно ограничил запросы' : 'Источник карты недоступен';
      throw new MapProviderError(`${message} (${response.status}).`);
    }

    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > budget) throw new MapProviderError('Превышен допустимый размер загрузки карты.');
      chunks.push(chunk);
    }
    const tile = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      tile.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return tile;
  };
}
