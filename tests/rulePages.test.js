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
    { collectionId: '42', offset: 16, limit: 4 },
    { collectionId: '', offset: 0, limit: 4, cursor: '' },
  ]);
  assert.equal(pages.collectionId.value, '');
  assert.equal(pages.page.value, 1);
  assert.equal(pages.loaded.value, true);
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
