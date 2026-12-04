import { MAX_TERRAIN_ZOOM, MAX_VECTOR_ZOOM } from '../../shared/mapArea.js';

export const mapLayers = [
  { id: 'terrain', label: 'Рельеф', defaultVisible: true },
  { id: 'land', label: 'Леса и землепользование', defaultVisible: true },
  { id: 'water', label: 'Водоёмы и реки', defaultVisible: true },
  { id: 'roads', label: 'Автомобильные дороги', defaultVisible: true },
  { id: 'rail', label: 'Железные дороги', defaultVisible: true },
  { id: 'boundaries', label: 'Административные границы', defaultVisible: true },
  { id: 'buildings', label: 'Здания', defaultVisible: true },
  { id: 'places', label: 'Названия населённых пунктов', defaultVisible: true },
  { id: 'poi', label: 'Точки интереса', defaultVisible: false },
];

const vectorAttribution = '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>';
const terrainAttribution = '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles (Mapzen, AWS)</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Источники данных о рельефе</a>';
const groups = Object.fromEntries(mapLayers.map(group => [group.id, group.defaultVisible]));
const featureClass = ['get', 'class'];
const name = ['coalesce', ['get', 'name:ru'], ['get', 'name'], ['get', 'name_en'], ''];
const font = ['Arial'];
const waterColor = '#a5c9d5';

function hasClass(...classes) {
  return ['match', featureClass, classes, true, false];
}

function scaleWithZoom(...stops) {
  return ['interpolate', ['linear'], ['zoom'], ...stops];
}

function vectorLayer(id, type, sourceLayer, group, properties) {
  return {
    id, type, source: 'vector', 'source-layer': sourceLayer, metadata: { 'spektr:group': group },
    ...properties,
  };
}

function roadFilter(...classes) {
  return ['all', ['==', ['geometry-type'], 'LineString'], hasClass(...classes)];
}

function roadLayer(id, filter, minzoom, color, width) {
  return vectorLayer(id, 'line', 'transportation', 'roads', {
    minzoom, filter, layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': color,
      'line-width': width,
      'line-opacity': ['case', ['==', ['get', 'brunnel'], 'tunnel'], 0.6, 1],
    },
  });
}

function labelLayer(id, sourceLayer, group, {
  minzoom = 0, maxzoom = 24, filter, size, color = '#37463f', placement = 'point', sortKey, offset = [0, 0],
}) {
  return vectorLayer(id, 'symbol', sourceLayer, group, {
    minzoom, maxzoom,
    ...(filter ? { filter } : {}),
    layout: {
      'symbol-placement': placement,
      ...(sortKey ? { 'symbol-sort-key': sortKey } : {}),
      'text-field': name,
      'text-font': font,
      'text-size': size,
      'text-padding': 3,
      'text-offset': offset,
    },
    paint: { 'text-color': color, 'text-halo-color': '#faf8ee', 'text-halo-width': 1.25 },
  });
}

const localRoads = roadFilter('minor', 'service', 'track');
const regionalRoads = roadFilter('primary', 'secondary', 'tertiary');
const highways = roadFilter('motorway', 'trunk');
const railways = roadFilter('rail', 'transit');
const poiFilter = ['all', ['==', ['geometry-type'], 'Point'], ['has', 'name'], ['<=', ['to-number', ['get', 'rank'], 10], 8]];
const rank = ['to-number', ['get', 'rank'], 15];

const layers = [
  { id: 'background', type: 'background', paint: { 'background-color': '#efede1' } },
  {
    id: 'terrain-hillshade', type: 'hillshade', source: 'terrain', metadata: { 'spektr:group': 'terrain' },
    paint: {
      'hillshade-exaggeration': 0.32,
      'hillshade-illumination-anchor': 'map',
      'hillshade-illumination-direction': 315,
      'hillshade-shadow-color': '#625d4f',
      'hillshade-highlight-color': '#ffffff',
      'hillshade-accent-color': '#82765d',
    },
  },
  vectorLayer('land-use', 'fill', 'landuse', 'land', {
    filter: hasClass('residential', 'suburb', 'commercial', 'industrial', 'cemetery', 'hospital', 'school'),
    paint: {
      'fill-color': ['match', featureClass, 'industrial', '#d3c9c8', 'cemetery', '#bdcaa9',
        ['hospital', 'school'], '#dbd2ba', '#ddd5c7'],
      'fill-opacity': 0.68,
    },
  }),
  vectorLayer('land-cover', 'fill', 'landcover', 'land', {
    paint: {
      'fill-color': ['match', featureClass, 'wood', '#9bb68d', 'grass', '#c0cea3',
        'wetland', '#a5c3ae', 'sand', '#dfcca1', 'ice', '#e8f1ee', '#cfd2b7'],
      'fill-opacity': 0.58,
    },
  }),
  vectorLayer('parks', 'fill', 'park', 'land', {
    paint: { 'fill-color': '#b2c99a', 'fill-opacity': 0.52, 'fill-outline-color': '#a0b58c' },
  }),
  vectorLayer('water-fill', 'fill', 'water', 'water', {
    filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': waterColor },
  }),
  vectorLayer('waterways', 'line', 'waterway', 'water', {
    filter: ['!=', ['get', 'brunnel'], 'tunnel'],
    paint: { 'line-color': '#82acbc', 'line-width': scaleWithZoom(6, 0.5, 12, 1.5, 17, 4) },
  }),
  vectorLayer('boundaries-national', 'line', 'boundary', 'boundaries', {
    filter: ['all', ['<=', ['to-number', ['get', 'admin_level'], 99], 2], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-color': '#9b7886', 'line-width': scaleWithZoom(2, 0.7, 10, 1.7), 'line-opacity': 0.79 },
  }),
  vectorLayer('boundaries-regional', 'line', 'boundary', 'boundaries', {
    minzoom: 5,
    filter: ['all', ['>', ['to-number', ['get', 'admin_level'], 0], 2],
      ['<=', ['to-number', ['get', 'admin_level'], 99], 6], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-color': '#a08a96', 'line-dasharray': [3, 2], 'line-width': 1, 'line-opacity': 0.74 },
  }),
  vectorLayer('buildings', 'fill', 'building', 'buildings', {
    minzoom: 13,
    paint: { 'fill-color': '#c8b9a9', 'fill-outline-color': '#baab9a', 'fill-opacity': scaleWithZoom(13, 0.5, 16, 0.92) },
  }),
  roadLayer('local-road-outline', localRoads, 12, '#c9beae', scaleWithZoom(12, 0.8, 15, 3.4, 19, 12)),
  roadLayer('local-road', localRoads, 12, '#fffdf3', scaleWithZoom(12, 0.4, 15, 2.4, 19, 10)),
  roadLayer('regional-road-outline', regionalRoads, 8, '#c5b59b', scaleWithZoom(8, 1.15, 13, 3.4, 19, 18)),
  roadLayer('regional-road', regionalRoads, 8, '#fff3d6', scaleWithZoom(8, 0.7, 13, 2.3, 19, 15)),
  roadLayer('highway-outline', highways, 5, '#bf9566', scaleWithZoom(5, 1.2, 13, 4.8, 19, 23)),
  roadLayer('highway', highways, 5, '#edc68e', scaleWithZoom(5, 0.65, 13, 3.5, 19, 19)),
  vectorLayer('trails', 'line', 'transportation', 'roads', {
    minzoom: 14,
    filter: roadFilter('path'),
    paint: { 'line-color': '#9c8869', 'line-dasharray': [2, 1.5], 'line-width': scaleWithZoom(14, 0.7, 18, 1.6) },
  }),
  vectorLayer('railway', 'line', 'transportation', 'rail', {
    minzoom: 9, filter: railways,
    paint: { 'line-color': '#827d79', 'line-width': scaleWithZoom(9, 0.8, 15, 2.8, 19, 5), 'line-opacity': 0.82 },
  }),
  vectorLayer('railway-ties', 'line', 'transportation', 'rail', {
    minzoom: 12, filter: railways,
    paint: { 'line-color': '#f5f0e5', 'line-width': scaleWithZoom(12, 0.65, 16, 1.65, 19, 3), 'line-dasharray': [2, 2] },
  }),
  labelLayer('water-label', 'water_name', 'water', {
    filter: ['==', ['geometry-type'], 'Point'], size: scaleWithZoom(3, 11, 12, 14, 17, 17), color: '#416e85',
  }),
  labelLayer('countries', 'place', 'places', {
    minzoom: 2, maxzoom: 8, filter: hasClass('country'), size: scaleWithZoom(2, 11, 7, 16), sortKey: rank,
  }),
  labelLayer('cities', 'place', 'places', {
    minzoom: 4, filter: hasClass('city'), size: scaleWithZoom(4, 11, 10, 16, 15, 19), sortKey: rank,
  }),
  labelLayer('towns', 'place', 'places', {
    minzoom: 8, filter: hasClass('town', 'village'), size: scaleWithZoom(8, 10, 12, 13, 16, 16), sortKey: rank,
  }),
  labelLayer('neighborhoods', 'place', 'places', {
    minzoom: 12, filter: hasClass('suburb', 'neighbourhood', 'hamlet', 'quarter'), size: scaleWithZoom(12, 10, 16, 14),
  }),
  labelLayer('street-label', 'transportation_name', 'roads', {
    minzoom: 13, size: scaleWithZoom(13, 10, 17, 13), color: '#5b5047', placement: 'line',
  }),
  vectorLayer('poi-marker', 'circle', 'poi', 'poi', {
    minzoom: 14, filter: poiFilter,
    paint: {
      'circle-color': '#517669', 'circle-radius': 2.75, 'circle-stroke-width': 1, 'circle-stroke-color': '#faf8ee',
    },
  }),
  labelLayer('poi-label', 'poi', 'poi', {
    minzoom: 15, filter: poiFilter, size: 11, color: '#3b675a', sortKey: rank, offset: [0, -0.85],
  }),
];

export function getMapLayerIds(style, group) {
  return style.layers.filter(layer => layer.metadata?.['spektr:group'] === group).map(layer => layer.id);
}

export function createMapStyle(region = null, visibleLayers = {}) {
  const host = region?.id ?? 'online';
  const { bounds } = region ?? {};
  const sourceBounds = Array.isArray(bounds) ? bounds : bounds && [bounds.west, bounds.south, bounds.east, bounds.north];
  const visibleGroups = { ...groups, ...visibleLayers };

  return {
    version: 8,
    sources: {
      vector: {
        type: 'vector', tiles: [`mapdata://${host}/vector/{z}/{x}/{y}`],
        maxzoom: Math.min(region?.maxZoom ?? MAX_VECTOR_ZOOM, MAX_VECTOR_ZOOM), attribution: vectorAttribution,
        ...(sourceBounds ? { bounds: [...sourceBounds] } : {}),
      },
      terrain: {
        type: 'raster-dem', tiles: [`mapdata://${host}/terrain/{z}/{x}/{y}`],
        maxzoom: Math.min(region?.maxZoom ?? MAX_TERRAIN_ZOOM, MAX_TERRAIN_ZOOM), tileSize: 256,
        encoding: 'terrarium', attribution: terrainAttribution,
        ...(sourceBounds ? { bounds: [...sourceBounds] } : {}),
      },
    },
    layers: structuredClone(layers).map(layer => {
      const group = layer.metadata?.['spektr:group'];
      if (group) layer.layout = { ...layer.layout, visibility: visibleGroups[group] ? 'visible' : 'none' };
      return layer;
    }),
  };
}
