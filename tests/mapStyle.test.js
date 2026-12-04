import assert from 'node:assert/strict';
import test from 'node:test';
import { createMapStyle, getMapLayerIds, mapLayers } from '../src/renderer/workspace/mapStyle.js';

test('the online map uses local label rendering and provider-scoped tile URLs', () => {
  const style = createMapStyle();
  assert.deepEqual(style.sources.vector.tiles, ['mapdata://online/vector/{z}/{x}/{y}']);
  assert.equal(style.sources.vector.maxzoom, 14);
  assert.deepEqual(style.sources.terrain.tiles, ['mapdata://online/terrain/{z}/{x}/{y}']);
  assert.equal(style.sources.terrain.encoding, 'terrarium');
  assert.equal(style.sources.terrain.tileSize, 256);
  assert.equal(style.sources.terrain.maxzoom, 15);
  assert.equal(style.glyphs, undefined);
  assert.equal(style.sprite, undefined);
  assert.match(style.sources.vector.attribution, /OpenStreetMap/);
  assert.match(style.sources.terrain.attribution, /tilezen\/joerd/);
});

test('offline sources use the saved region and its maximum tile zoom', () => {
  const region = { id: '53af9969-1d8f-4c2c-a815-6c00a660f959', maxZoom: 11, bounds: [37.2, 55.4, 38, 56] };
  const style = createMapStyle(region);
  for (const name of ['vector', 'terrain']) {
    const source = style.sources[name];
    assert.deepEqual(source.tiles, [`mapdata://53af9969-1d8f-4c2c-a815-6c00a660f959/${name}/{z}/{x}/{y}`]);
    assert.deepEqual(source.bounds, region.bounds);
    assert.equal(source.maxzoom, 11);
  }
  const highestDetail = createMapStyle({ ...region, maxZoom: 18 });
  assert.equal(highestDetail.sources.vector.maxzoom, 14);
  assert.equal(highestDetail.sources.terrain.maxzoom, 15);
});

test('layer group overrides change only the selected group in a new style', () => {
  const style = createMapStyle(null, { roads: false, poi: true });
  const defaultStyle = createMapStyle();
  for (const group of mapLayers) {
    const ids = getMapLayerIds(style, group.id);
    assert.ok(ids.length, `${group.id} needs at least one layer`);
    const visible = { roads: false, poi: true }[group.id] ?? group.defaultVisible;
    for (const id of ids) {
      const layer = style.layers.find(layer => layer.id === id);
      assert.equal(layer.layout.visibility, visible ? 'visible' : 'none');
      const defaultLayer = defaultStyle.layers.find(layer => layer.id === id);
      assert.equal(defaultLayer.layout.visibility, group.defaultVisible ? 'visible' : 'none');
    }
  }
});
