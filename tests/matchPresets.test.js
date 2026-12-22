import assert from 'node:assert/strict';
import test from 'node:test';
import { readPresets } from '../src/renderer/features/matches/presets.ts';
import { defaults } from '../src/renderer/features/matches/review.ts';

test('old status filters are cleared without dropping the remaining criteria', () => {
  const filters = { search: 'город', kind: '', collection: 'News', minPriority: '9',
    review: { ...defaults, favorites: true, status: 'working' } };
  const getItem = () => JSON.stringify([{ name: 'Новости', filters }]);
  const [preset] = readPresets({ getItem }, 'key');
  assert.deepEqual(preset.filters.collections, ['News']);
  assert.ok(!('minPriority' in preset.filters));
  assert.equal(preset.filters.review.status, '');
  assert.equal(preset.filters.review.favorites, true);
  assert.equal(preset.filters.search, 'город');
});

test('invalid or damaged saved filters cannot replace a valid query', () => {
  const filters = { search: '', kind: '', collections: ['News', 'City'], review: defaults };
  const valid = { name: 'Inbox', filters };
  const read = raw => readPresets({ getItem: () => raw }, 'key');
  for (const value of ['{', '{}', 'null']) assert.deepEqual(read(value), []);
  assert.deepEqual(read(JSON.stringify([null, {}, valid,
    { name: 'bad', filters: { ...filters, collections: ['News', 1] } },
    { name: 'bad', filters: { ...filters, sortBy: 'unknown' } },
    { name: 'bad', filters: { ...filters, review: { ...defaults, favorites: 'false' } } },
  ])), [valid]);
});
