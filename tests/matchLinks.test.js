import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope } from 'vue';
import { DesktopError } from '../src/renderer/api/telegram.ts';
import { useMatchLink } from '../src/renderer/features/matches/useMatchLink.ts';
import { matchType } from '../src/renderer/features/matches/matchType.ts';

test('feed labels use the verified chat kind even when posts and groups have the same link format', () => {
  const row = { kind: 'message', postUrl: 'https://t.me/c/44/13' };
  assert.equal(matchType({ ...row, chatKind: 'channel' }), 'post');
  for (const chatKind of ['group', 'supergroup', 'user']) {
    assert.equal(matchType({ ...row, chatKind }), 'chatMessage');
  }
  assert.equal(matchType({ ...row, kind: 'comment', chatKind: 'channel' }), 'comment');
  for (const chatKind of [undefined, '', 'channel_or_supergroup', 'unknown']) {
    assert.equal(matchType({ ...row, chatKind }), 'message');
  }
});

test('a chat message uses the existing Telegram link operation with a message-specific notice', async t => {
  const calls = [];
  const links = fixture(t, async request => {
    calls.push(request);
    throw new DesktopError('private', 'NOT_FOUND');
  });
  await links.open('message');
  assert.deepEqual(calls, [{ id: '9007199254740993', kind: 'post' }]);
  assert.match(links.error.value, /Сообщение не найдено/);
});

function fixture(t, resolveMatchLink) {
  const scope = effectScope();
  t.after(() => scope.stop());
  const opened = [];
  const links = scope.run(() => useMatchLink({
    resolveMatchLink, openTelegramLink: async url => { opened.push(url); },
  }, '9007199254740993'));
  return { ...links, opened, close: () => scope.stop() };
}

test('only a verified URL opens, simultaneous clicks are ignored and retries check again', async t => {
  const first = Promise.withResolvers();
  const calls = [];
  const links = fixture(t, async request => {
    calls.push(request);
    if (calls.length === 1) return first.promise;
    throw new DesktopError('private', 'NOT_FOUND');
  });
  const reading = links.open('comment');
  await links.open('post');
  assert.equal(links.pending.value, 'comment');
  assert.deepEqual(links.opened, []);
  assert.deepEqual(calls, [{ id: '9007199254740993', kind: 'comment' }]);
  first.resolve({ url: 'https://t.me/c/44/13?comment=8' });
  await reading;
  await links.open('comment');
  assert.match(links.error.value, /Комментарий/);
  assert.equal(links.pending.value, undefined);
  assert.deepEqual(links.opened, ['https://t.me/c/44/13?comment=8']);
});

test('closing the details cancels a delayed external launch', async t => {
  const check = Promise.withResolvers();
  const links = fixture(t, () => check.promise);
  const reading = links.open('post');
  links.close();
  check.resolve({ url: 'https://t.me/c/44/13' });
  await reading;
  assert.deepEqual(links.opened, []);
});

test('unavailable links, offline sessions and older servers never trigger the external handler', async t => {
  for (const [code, expected] of [['NOT_FOUND', /Пост не найден/], ['PERMISSION_DENIED', /Чат недоступен/],
    ['UNIMPLEMENTED', /обновить Spektr Server/], ['FAILED_PRECONDITION', /сессии/], ['UNAVAILABLE', /проверить ссылку/]]) {
    const links = fixture(t, async () => { throw new DesktopError('private', code); });
    await links.open('post');
    assert.deepEqual(links.opened, []);
    assert.match(links.error.value, expected);
    assert.doesNotMatch(links.error.value, /private/);
  }
});
