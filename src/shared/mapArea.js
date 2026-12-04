export const MIN_MAP_ZOOM = 1;
export const MAX_VECTOR_ZOOM = 14;
export const MAX_TERRAIN_ZOOM = 15;
export const MAX_MAP_ZOOM = MAX_VECTOR_ZOOM;
export const MAX_REGION_TILES = 3000;
export const MAX_REGION_BYTES = 50_000_000;
export const WEB_MERCATOR_LATITUDE = 85.0511287798066;

const tilePattern = /^(vector|terrain)\/(0|[1-9]\d?)\/(0|[1-9]\d{0,4})\/(0|[1-9]\d{0,4})$/;

export class MapRegionError extends Error {}

export function isMapTileKey(key) {
  const match = typeof key === 'string' && tilePattern.exec(key);
  if (!match) return false;
  const [, layer, z, x, y] = match;
  const maxZoom = layer === 'terrain' ? MAX_TERRAIN_ZOOM : MAX_VECTOR_ZOOM;
  const width = 2 ** Number(z);
  return Number(z) <= maxZoom && Number(x) < width && Number(y) < width;
}

function checkedBounds(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !Array.from(bounds).every(Number.isFinite)) {
    throw new MapRegionError('Выберите прямоугольный участок карты.');
  }
  const [west, south, east, north] = bounds;
  if (west < -180 || east > 180 || west > east) {
    throw new MapRegionError('Разделите участок на две области по меридиану 180°.');
  }
  const bottom = Math.max(south, -WEB_MERCATOR_LATITUDE);
  const top = Math.min(north, WEB_MERCATOR_LATITUDE);
  if (west === east || south < -90 || north > 90 || bottom >= top) {
    throw new MapRegionError('Границы участка должны охватывать часть видимой карты.');
  }
  return [west, bottom, east, top];
}

function projectedY(latitude, width) {
  const projected = width * (1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2;
  const nearestEdge = Math.round(projected);
  // Inverse Mercator coordinates at true tile edges can round to either side.
  return Math.abs(projected - nearestEdge) <= 8 * width * Number.EPSILON ? nearestEdge : projected;
}

function tileRange(start, end, width) {
  const first = Math.max(0, Math.min(width - 1, Math.floor(start)));
  const last = Math.max(first, Math.min(width - 1, Math.ceil(end) - 1));
  return [first, last];
}

export function planMapArea(bounds, maxZoom) {
  const area = checkedBounds(bounds);
  if (!Number.isInteger(maxZoom) || maxZoom < MIN_MAP_ZOOM || maxZoom > MAX_MAP_ZOOM) {
    throw new MapRegionError(`Выберите детализацию от ${MIN_MAP_ZOOM} до ${MAX_MAP_ZOOM}.`);
  }

  const [west, south, east, north] = area;
  const tiles = [];
  for (let zoom = 0; zoom <= maxZoom; zoom += 1) {
    const width = 2 ** zoom;
    const [minX, maxX] = tileRange(width * (west + 180) / 360, width * (east + 180) / 360, width);
    const [minY, maxY] = tileRange(projectedY(north, width), projectedY(south, width), width);
    const terrain = zoom <= MAX_TERRAIN_ZOOM;
    const count = (maxX - minX + 1) * (maxY - minY + 1) * (terrain ? 2 : 1);
    if (tiles.length + count > MAX_REGION_TILES) {
      throw new MapRegionError(`В участке больше ${MAX_REGION_TILES} тайлов. Уменьшите область или детализацию.`);
    }
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        tiles.push(`vector/${zoom}/${x}/${y}`);
        if (terrain) tiles.push(`terrain/${zoom}/${x}/${y}`);
      }
    }
  }
  return { bounds: area, maxZoom, count: tiles.length, tiles };
}
