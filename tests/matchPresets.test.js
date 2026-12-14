import assert from 'node:assert/strict';
import test from 'node:test';
import { readPresets } from '../src/renderer/features/matches/presets.ts';
import { defaults } from '../src/renderer/features/matches/review.ts';

test('invalid or damaged saved filters cannot replace a valid query', () => {
  const filters = { search: '', kind: '', collection: '', minPriority: '', review: defaults };
  const valid = { name: 'Inbox', filters };
  const read = raw => readPresets({ getItem: () => raw }, 'key');
  for (const value of ['{', '{}', 'null']) assert.deepEqual(read(value), []);
  assert.deepEqual(read(JSON.stringify([null, {}, valid,
    { name: 'bad', filters: { ...filters, sortBy: 'unknown' } },
    { name: 'bad', filters: { ...filters, review: { ...defaults, favorites: 'false' } } },
  ])), [valid]);
});
