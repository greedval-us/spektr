import { createHash, verify } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { updateKey } from './key.js';

/** @typedef {{version: string, variant: string, size: number, sha256: string}} Release */

/** @param {string} version */
function versionNumber(version) {
  if (typeof version !== 'string' || !/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(version)) throw new Error('Invalid version');
  return BigInt(version.split('.').map(part => part.padStart(8, '0')).join(''));
}

/** @param {{manifest: Buffer, signature: Buffer}} signed @param {string} variant @param {string} current @param {string} [key] */
export function newerRelease({ manifest, signature }, variant, current, key = updateKey) {
  if (!manifest.length && !signature.length) return null;
  if (!verify(null, manifest, key, signature)) throw new Error('Invalid signature');
  /** @type {unknown} */
  const value = JSON.parse(manifest.toString());
  if (!value || typeof value !== 'object' ||
    !('variant' in value) || value.variant !== variant ||
    !('version' in value) || typeof value.version !== 'string' ||
    !('size' in value) || typeof value.size !== 'number' || !Number.isSafeInteger(value.size) ||
    value.size < 1 || value.size > 1024 ** 3 ||
    !('sha256' in value) || typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.sha256)) {
    throw new Error('Invalid release');
  }
  const { version, size, sha256 } = value;
  return versionNumber(version) > versionNumber(current) ? { version, variant, size, sha256 } : null;
}

/** @param {AsyncIterable<Buffer>} chunks @param {Release} release @param {string} path @param {(value: number) => void} progress */
export async function downloadVerified(chunks, release, path, progress) {
  const hash = createHash('sha256');
  let size = 0;
  async function* checked() {
    for await (const chunk of chunks) {
      size += chunk.length;
      if (size > release.size || !chunk.length) throw new Error('Invalid size');
      hash.update(chunk);
      yield chunk;
      progress(size / release.size);
    }
    if (size !== release.size || hash.digest('hex') !== release.sha256) throw new Error('Invalid download');
  }
  await pipeline(checked(), createWriteStream(path, { flags: 'wx' }));
}
