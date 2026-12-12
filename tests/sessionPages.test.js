import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, shallowRef } from 'vue';
import { sessionListPageSize as size } from '../src/renderer/config/workspace.js';
import { useSessionPages } from '../src/renderer/features/sessions/useSessionPages.ts';

function directory(t, length) {
  const rows = shallowRef(Array.from({ length }, (_, index) => ({
    accountName: 'reader-' + index, connected: index % 2 === 0,
  })));
  const scope = effectScope();
  t.after(() => scope.stop());
  return { rows, ...scope.run(() => useSessionPages(() => rows.value)) };
}

test('large session lists expose one bounded page and search across every page', t => {
  const list = directory(t, 10_000);
  assert.deepEqual(list.counts.value, { all: 10_000, active: 5000, inactive: 5000 });
  assert.equal(list.visible.value.length, size);
  list.navigate('next');
  assert.equal(list.visible.value[0], list.rows.value[size]);
  list.filter.value = 'inactive';
  assert.equal(list.page.value, 1);
  assert.equal(list.visible.value.length, size);
  assert.ok(list.visible.value.every(row => !row.connected));
  list.navigate('next');
  list.search.value = ' READER-9999 ';
  assert.equal(list.page.value, 1);
  assert.deepEqual(list.visible.value, [list.rows.value.at(-1)]);
  assert.equal(list.hasNext.value, false);
  list.filter.value = 'active';
  assert.deepEqual(list.visible.value, []);
});

test('polls retain session filters and page, clamping the page after removal of its last row', t => {
  const list = directory(t, size * 2 + 1);
  list.filter.value = 'active';
  list.search.value = 'reader';
  list.navigate('next');
  list.rows.value = structuredClone(list.rows.value);
  assert.equal(list.page.value, 2);
  assert.equal(list.visible.value.length, 1);
  list.rows.value = list.rows.value.slice(0, -1);
  assert.equal(list.page.value, 1);
  assert.equal(list.visible.value.length, size);
  assert.equal(list.search.value, 'reader');
  assert.equal(list.filter.value, 'active');
  assert.equal(list.hasNext.value, false);
});
