import test from 'node:test';
import assert from 'node:assert/strict';
import { useConversation } from '../src/renderer/features/matches/useConversation.ts';

test('conversation preserves scroll position and drops overlap in both directions', async () => {
  const requests = [];
  const pages = [[5, 6], [3, 4, 5], [6, 7], []];
  const feed = { scrollTop: 50, querySelector: () => null,
    get scrollHeight() { return view.items.value.length * 30; } };
  const view = useConversation({ async readConversation(request) {
    requests.push(request);
    const ids = pages.shift();
    return { anchor: 5, items: ids.map(id => ({ id })), oldest: ids[0] || 0, newest: ids.at(-1) || 0 };
  } }, '99', { value: feed });
  await view.load();
  await Promise.all([view.load('older'), view.load('older')]);
  assert.equal(feed.scrollTop, 110);
  await view.load('newer');
  await view.load('older');
  assert.deepEqual(requests.map(r => r.cursor), [0, 5, 6, 3]);
  assert.equal(view.older.value, 0);
  assert.deepEqual(view.items.value.map(m => m.id), [3, 4, 5, 6, 7]);
});
