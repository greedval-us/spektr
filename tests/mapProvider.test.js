import assert from 'node:assert/strict';
import test from 'node:test';
import { createMapTileFetcher } from '../src/main/map/provider.js';

test('loads vector and elevation tiles only from their known providers', async () => {
  const calls = [];
  const fetchTile = createMapTileFetcher('Spektr/0.1.0 (greedval-us/spektr)', async (url, options) => {
    calls.push([url, options.headers['User-Agent'], options.redirect]);
    return new Response(new Uint8Array([1, 2]));
  });
  assert.deepEqual(await fetchTile('vector/12/2400/1200'), new Uint8Array([1, 2]));
  assert.deepEqual(await fetchTile('terrain/12/2400/1200'), new Uint8Array([1, 2]));
  await assert.rejects(fetchTile('vector/12/2400/../../secret'), TypeError);
  await assert.rejects(fetchTile('vector/2/4/0'), TypeError);
  await assert.rejects(fetchTile('https://example.org/'), TypeError);
  assert.deepEqual(calls, [
    ['https://tiles.openfreemap.org/planet/latest/12/2400/1200.pbf', 'Spektr/0.1.0 (greedval-us/spektr)', 'error'],
    ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/2400/1200.png', 'Spektr/0.1.0 (greedval-us/spektr)', 'error'],
  ]);
});

test('keeps missing tiles separate from unavailable providers and enforces download budgets', async () => {
  const fetchEmpty = createMapTileFetcher('Spektr/test', async () => new Response(null, { status: 204 }));
  assert.equal(await fetchEmpty('vector/4/5/6'), null);
  const fetchMissing = createMapTileFetcher('Spektr/test', async () => new Response(null, { status: 404 }));
  assert.equal(await fetchMissing('terrain/4/5/6'), null);
  await assert.rejects(fetchMissing('vector/4/5/6'), /404/);
  const fetchLimited = createMapTileFetcher('Spektr/test', async () => new Response(null, { status: 429 }));
  await assert.rejects(fetchLimited('vector/4/5/6'), /429/);
  const fetchLarge = createMapTileFetcher('Spektr/test', async () => new Response(new Uint8Array([1, 2, 3])));
  await assert.rejects(fetchLarge('vector/4/5/6', undefined, 2), /размер/);
});
