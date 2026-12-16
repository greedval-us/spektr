import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { downloadVerified, newerRelease } from '../src/main/updates/release.js';

const data = Buffer.from('portable');
const release = { variant: 'portable', version: '0.1.10', size: data.length,
  sha256: createHash('sha256').update(data).digest('hex') };

test('updates require a signed newer version for this distribution', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const manifest = Buffer.from(JSON.stringify(release));
  const signed = { manifest, signature: sign(null, manifest, privateKey) };
  assert.deepEqual(newerRelease(signed, 'portable', '0.1.9', publicKey), release);
  assert.equal(newerRelease(signed, 'portable', '0.1.10', publicKey), null);
  assert.equal(newerRelease(signed, 'portable', '1.0.0', publicKey), null);
  assert.throws(() => newerRelease(signed, 'setup', '0.1.9', publicKey));
  assert.throws(() => newerRelease(signed, 'portable', '0.1.9'));
  manifest[0] ^= 1;
  assert.throws(() => newerRelease(signed, 'portable', '0.1.9', publicKey));
});

test('stream verification rejects truncated, oversized and modified downloads', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'client-update-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const save = (chunks, name) => downloadVerified(chunks, release, join(dir, name), () => {});
  await save([data.subarray(0, 3), data.subarray(3)], 'valid');
  assert.deepEqual(await readFile(join(dir, 'valid')), data);
  await assert.rejects(save([data.subarray(1)], 'short'));
  await assert.rejects(save([data, data], 'large'));
  await assert.rejects(save([Buffer.alloc(data.length)], 'modified'));
});
