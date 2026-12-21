import { DesktopError } from '../src/renderer/api/telegram.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { useConversation } from '../src/renderer/features/matches/useConversation.ts';

test('a failed switch preserves the thread, then retries the same view from its anchor', async () => {
  const requests = [];
  const view = useConversation({ async readConversation(query) {
    requests.push(query);
    if (requests.length === 2) throw Error('timeout');
    return { anchor: 8, discussion: true, post: query.wholeChat ? null : { id: 4 },
      items: [{ id: 8 }], oldest: 8, newest: 8 };
  } }, '10', { value: null });
  await view.load();
  const thread = view.items.value;
  await view.load('switch');
  assert.equal(view.items.value, thread);
  assert.equal(view.post.value.id, 4);
  assert.equal(view.wholeChat.value, false);
  assert.equal(view.failed.value, 'switch');
  await view.load(view.failed.value);
  assert.deepEqual(requests[1], requests[2]);
  assert.equal(requests[2].cursor, 0);
  assert.equal(view.wholeChat.value, true);
  assert.equal(view.post.value, null);
  assert.equal(view.failed.value, undefined);
});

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
  feed.scrollTop = 50;
  await Promise.all([view.load('older'), view.load('older')]);
  assert.equal(feed.scrollTop, 110);
  await view.load('newer');
  await view.load('older');
  assert.deepEqual(requests.map(r => r.cursor), [0, 5, 6, 3]);
  assert.equal(view.older.value, 0);
  assert.deepEqual(view.items.value.map(m => m.id), [3, 4, 5, 6, 7]);
});

test('missing anchor never commits neighbours or a post and can be retried', async () => {
  const pages = [
    { anchor: 8, items: [{ id: 9 }], post: { id: 8 }, oldest: 9, newest: 9 },
    { anchor: 0, items: [] },
    { anchor: 8, items: [{ id: 8 }], oldest: 8, newest: 8 },
  ];
  const view = useConversation({ readConversation: async () => pages.shift() }, '10', { value: null });
  for (let i = 0; i < 2; i++) {
    await view.load();
    assert.equal(view.failed.value, 'initial');
    assert.match(view.notice.value, /Сообщение не найдено/);
    assert.deepEqual(view.items.value, []);
    assert.equal(view.post.value, null);
    assert.equal(view.older.value, 0);
    assert.equal(view.newer.value, 0);
  }
  await view.load(view.failed.value);
  assert.equal(view.anchor.value, 8);
  assert.equal(view.notice.value, '');
});

test('inaccessible groups, missing messages and connection failures have distinct safe notices', async () => {
  for (const [code, text] of [['NOT_FOUND', /Сообщение не найдено/], ['PERMISSION_DENIED', /Чат недоступен/],
    ['UNAVAILABLE', /Проверьте соединение/]]) {
    const view = useConversation({ async readConversation() {
      throw new DesktopError('private peer details', code);
    } }, '10', { value: null });
    await view.load();
    assert.match(view.notice.value, text);
    assert.doesNotMatch(view.notice.value, /private/);
    assert.equal(view.busy.value, false);
  }
});
