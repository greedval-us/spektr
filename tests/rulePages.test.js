import assert from 'node:assert/strict';
import test from 'node:test';
import { useRulePages } from '../src/renderer/features/rules/stores/rulePages.ts';

const view = total => ({ collections: [], rules: [], total });

test('a missing collection takes precedence over a now out-of-range page', async () => {
  const requests = [];
  const pages = useRulePages({ async listRules(input) {
    requests.push(input);
    return view(9);
  } });
  await pages.read({ collection: '42', start: 16, size: 4 });
  assert.deepEqual(requests, [
    { collectionId: '42', offset: 16, limit: 4, knownCollectionsVersion: '' },
    { collectionId: '', offset: 0, limit: 4, cursor: '' },
  ]);
  assert.equal(pages.collectionId.value, '');
  assert.equal(pages.page.value, 1);
  assert.equal(pages.loaded.value, true);
});

test('rules accept a retained directory only after its version was displayed, also during filtered paging', async () => {
  const requests = [];
  const directory = [{ id: '42', name: 'Работа', version: '1' }];
  const pages = useRulePages({ async listRules(query) {
    requests.push(query.knownCollectionsVersion);
    return { ...view(2), collectionsVersion: 'v1', collections: query.knownCollectionsVersion ? null : structuredClone(directory) };
  } });
  await pages.read({ collection: '42', size: 1 });
  const first = pages.collections.value;
  await pages.read({ start: 1 });
  assert.equal(pages.collections.value, first);
  assert.equal(pages.collectionId.value, '42');
  assert.equal(pages.page.value, 2);
  pages.clearPages();
  await pages.read();
  assert.notEqual(pages.collections.value, first);
  assert.deepEqual(pages.collections.value, directory);
  assert.deepEqual(requests, ['', 'v1', '']);
});

test('an obsolete rules response cannot acknowledge its version or replace a newer directory', async () => {
  const stale = Promise.withResolvers();
  const requests = [];
  const pages = useRulePages({ listRules(query) {
    requests.push(query.knownCollectionsVersion);
    if (requests.length === 1) return stale.promise;
    return { ...view(2), collectionsVersion: 'v2', collections: requests.length === 2 ? [{ id: '2' }] : null };
  } });
  const pending = pages.read();
  await pages.read();
  stale.resolve({ ...view(2), collectionsVersion: 'v1', collections: [{ id: '1' }] });
  await pending;
  await pages.read();
  assert.deepEqual(pages.collections.value, [{ id: '2' }]);
  assert.deepEqual(requests, ['', '', 'v2']);
});

test('a shrunken catalog redirects to its last page and reset discards a pending redirect', async () => {
  const redirects = Promise.withResolvers();
  const started = Promise.withResolvers();
  const pages = useRulePages({ async listRules(input) {
    if (input.offset === 16) return view(9);
    started.resolve(input);
    return redirects.promise;
  } });
  const read = pages.read({ start: 16, size: 4 });
  assert.deepEqual(await started.promise, { collectionId: '', offset: 8, limit: 4 });
  assert.equal(pages.loading.value, true);
  pages.clearPages();
  redirects.resolve(view(9));
  await read;
  assert.equal(pages.page.value, 1);
  assert.equal(pages.total.value, 0);
  assert.equal(pages.loaded.value, false);
  assert.equal(pages.loading.value, false);
});
