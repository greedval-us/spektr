import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AvatarCache } from '../src/renderer/features/matches/avatarCache.ts';

const origin = { account: 'reader', avatarSession: '10', id: '55' };

test('rows and conversation share in-flight and completed reads within one Telegram session', async () => {
  const calls = [];
  const cache = new AvatarCache({ async readAvatar(request) {
    calls.push(request);
    return { base64: 'aW1hZ2U=', avatarKey: request.key === '5/0' ? '5/1' : request.key };
  } });
  const [first, duplicate, bubble] = await Promise.all([
    cache.get('5/0', origin), cache.get('5/0', { ...origin, id: '56' }), cache.get('5/1', origin),
  ]);
  assert.equal(await first.text(), 'image');
  assert.equal(first, duplicate);
  assert.equal(first, bubble);
  assert.equal(await cache.get('5/1', origin), first);
  assert.equal(calls.length, 1);
  const updated = await cache.get('5/2', origin);
  assert.equal(await cache.get('5/0', origin), updated);
  await cache.get('5/0', { ...origin, avatarSession: '11' });
  assert.deepEqual(calls.map(c => c.key), ['5/0', '5/2', '5/0']);
});

test('failed reads fall back without repeatedly requesting a missing avatar', async () => {
  let count = 0;
  const cache = new AvatarCache({ async readAvatar() { count++; throw Error(); } });
  assert.equal(await cache.get('5/0', origin), undefined);
  assert.equal(await cache.get('5/0', origin), undefined);
  assert.equal(count, 1);
});
