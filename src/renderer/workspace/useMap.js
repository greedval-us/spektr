import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { addProtocol, Map, Marker, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MAX_MAP_ZOOM, MIN_MAP_ZOOM, planMapArea } from '../../shared/mapArea.js';
import { createMapStyle, getMapLayerIds, mapLayers } from './mapStyle.js';

setWorkerUrl(workerUrl);

addProtocol('mapdata', async ({ url }, controller) => {
  const { hostname, pathname } = new URL(url);
  const key = pathname.slice(1);
  let bytes;
  try {
    bytes = await window.spektrMap.tile(hostname, key);
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    throw new Error(error.message, { cause: { source: hostname, kind: key.split('/')[0] } });
  }
  controller.signal.throwIfAborted();
  if (bytes?.byteLength) return { data: new Uint8Array(bytes).buffer };
  if (key.startsWith('vector/')) return { data: new ArrayBuffer(0) };

  const canvas = new OffscreenCanvas(256, 256);
  const context = canvas.getContext('2d');
  context.fillStyle = '#800000';
  context.fillRect(0, 0, 256, 256);
  return { data: canvas.transferToImageBitmap() };
});

const defaultCamera = { center: [37.6173, 55.7558], zoom: 4.4 };
const sourceKey = 'spektr.map.source';

export function useMap(container) {
  const regions = ref([]);
  const selected = ref('online');
  const activeRegion = computed(() => regions.value.find(area => area.id === selected.value));
  const progress = ref(null);
  const zoomLimit = ref(13);
  const bounds = ref(null);
  const zoom = ref(0);
  const coordinates = ref('');
  const elevation = ref(null);
  const relief3d = ref(false);
  const ready = ref(false);
  const tilesReady = ref(false);
  const problem = ref('');
  const visibleLayers = ref(Object.fromEntries(mapLayers.map(group => [group.id, group.defaultVisible])));
  let map;
  let marker;
  let unsubscribe;
  let observer;
  let disposed = false;
  let camera = defaultCamera;
  let fallbackTimer;
  let sourceRevision = 0;

  const estimate = computed(() => {
    if (!bounds.value) return { count: 0 };
    try {
      return { count: planMapArea(bounds.value, zoomLimit.value).count };
    } catch (error) {
      return { count: 0, error: error.message };
    }
  });

  function updateView() {
    const { lng, lat } = map.getCenter();
    const box = map.getBounds();
    bounds.value = [Math.max(-180, box.getWest()), box.getSouth(), Math.min(180, box.getEast()), box.getNorth()];
    zoom.value = map.getZoom();
    coordinates.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    elevation.value = relief3d.value ? map.queryTerrainElevation([lng, lat]) : null;
  }

  function fitRegion(region) {
    const [west, south, east, north] = region.bounds;
    map.fitBounds([[west, south], [east, north]], { padding: 0, maxZoom: region.maxZoom + 1, duration: 0 });
  }

  function setSource(id, persist = true) {
    if (!map || id === selected.value) return;
    clearTimeout(fallbackTimer);
    fallbackTimer = undefined;
    sourceRevision += 1;
    if (selected.value === 'online') camera = { center: map.getCenter(), zoom: map.getZoom() };
    const region = regions.value.find(area => area.id === id);
    selected.value = region?.id ?? 'online';
    if (persist) localStorage.setItem(sourceKey, selected.value);
    problem.value = '';
    marker?.remove();
    ready.value = false;
    tilesReady.value = false;
    map.setStyle(createMapStyle(region, visibleLayers.value), { diff: false });
    if (region) fitRegion(region);
    else map.jumpTo(camera);
  }

  function setLayer(id, visible) {
    visibleLayers.value[id] = visible;
    if (!map || !ready.value) return;
    for (const layer of getMapLayerIds(map.getStyle(), id)) {
      map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none');
    }
  }

  function setRelief(enabled) {
    relief3d.value = enabled;
    if (!map || !ready.value) return;
    map.setTerrain(enabled ? { source: 'terrain', exaggeration: 1 } : null);
    map.jumpTo({ pitch: enabled ? 50 : 0 });
    updateView();
  }

  function showLocation(point, level = 11) {
    if (!map) return false;
    const [lng, lat] = point;
    const area = activeRegion.value;
    if (area) {
      const [west, south, east, north] = area.bounds;
      if (lng < west || lng > east || lat < south || lat > north) return false;
    }
    map.jumpTo({ center: point, zoom: Math.min(level, area ? area.maxZoom + 1 : 18) });
    if (!marker) {
      const target = document.createElement('span');
      target.className = 'map-search-pin';
      target.setAttribute('aria-hidden', 'true');
      marker = new Marker({ element: target });
    }
    marker.setLngLat(point).addTo(map);
    return true;
  }

  function suggestDetail() {
    zoomLimit.value = Math.min(MAX_MAP_ZOOM, Math.max(MIN_MAP_ZOOM, Math.floor(zoom.value) + 2));
  }

  async function download(name) {
    if (!map || progress.value) return;
    problem.value = '';
    const view = { bounds: [...bounds.value], maxZoom: zoomLimit.value, name };
    const originalSource = sourceRevision;
    progress.value = { done: 0, total: estimate.value.count, bytes: 0 };
    try {
      const region = await window.spektrMap.download(view);
      if (region && !disposed) {
        regions.value = await window.spektrMap.list();
        if (sourceRevision === originalSource) setSource(region.id);
      }
      return region;
    } catch (error) {
      problem.value = error.message;
    } finally {
      progress.value = null;
    }
  }

  async function remove(id) {
    try {
      await window.spektrMap.remove(id);
      if (selected.value === id) setSource('online');
      regions.value = await window.spektrMap.list();
    } catch (error) {
      problem.value = error.message;
    }
  }

  async function cancel() {
    try {
      await window.spektrMap.cancel();
    } catch (error) {
      problem.value = error.message;
    }
  }

  onMounted(async () => {
    try {
      regions.value = await window.spektrMap.list();
    } catch {
      problem.value = 'Не удалось прочитать список сохранённых участков.';
    }
    if (disposed) return;
    try {
      const stored = regions.value.find(area => area.id === localStorage.getItem(sourceKey));
      const region = stored ?? (navigator.onLine ? null : regions.value[0]);
      selected.value = region?.id ?? 'online';
      map = new Map({
        container: container.value,
        style: createMapStyle(region, visibleLayers.value),
        ...defaultCamera,
        maxZoom: 19,
        renderWorldCopies: false,
        attributionControl: false,
        locale: { 'NavigationControl.ZoomIn': 'Приблизить', 'NavigationControl.ZoomOut': 'Отдалить',
          'NavigationControl.ResetBearing': 'Север сверху' },
      });
      map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
      map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
      map.getCanvas().setAttribute('aria-label', 'Интерактивная карта');
      map.on('moveend', updateView);
      map.on('style.load', () => {
        ready.value = true;
        for (const [layer, visible] of Object.entries(visibleLayers.value)) setLayer(layer, visible);
        if (relief3d.value) setRelief(true);
      });
      map.on('sourcedata', event => {
        if (event.sourceId !== 'vector' || event.tile?.state !== 'loaded') return;
        tilesReady.value = true;
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = undefined;
          problem.value = '';
        }
      });
      map.on('idle', () => {
        if (relief3d.value) updateView();
      });
      map.on('error', ({ error }) => {
        if (error?.cause?.source !== selected.value) return;
        problem.value = error.cause.kind === 'terrain' && selected.value === 'online'
          ? 'Рельеф онлайн-карты временно недоступен.' : error.message;
        if (selected.value !== 'online' || error.cause.kind !== 'vector' ||
            tilesReady.value || !regions.value.length || fallbackTimer) return;
        fallbackTimer = setTimeout(() => {
          fallbackTimer = undefined;
          if (tilesReady.value || selected.value !== 'online' || !regions.value.length) return;
          setSource(regions.value[0].id, false);
          problem.value = 'Интернет-карта недоступна. Открыт сохранённый участок.';
        }, 750);
      });
      if (region) fitRegion(region);
      updateView();
      suggestDetail();
      observer = new ResizeObserver(() => map.resize());
      observer.observe(container.value);
      unsubscribe = window.spektrMap.onProgress(value => { if (progress.value) progress.value = value; });
    } catch {
      if (!disposed) problem.value = 'Карта не запустилась. Проверьте поддержку WebGL 2 в Windows.';
    }
  });

  onBeforeUnmount(() => {
    disposed = true;
    clearTimeout(fallbackTimer);
    unsubscribe?.();
    observer?.disconnect();
    if (progress.value) void cancel();
    marker?.remove();
    map?.remove();
  });

  return { regions, selected, activeRegion, progress, zoomLimit, coordinates, elevation, relief3d,
    ready, tilesReady, problem, visibleLayers, estimate, suggestDetail, setSource, setLayer, setRelief, showLocation,
    download, cancel, remove };
}
