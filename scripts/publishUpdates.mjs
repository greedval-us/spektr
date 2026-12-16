import { createHash, createPublicKey, sign } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { updateKey } from '../src/main/updates/key.js';

const destination = process.argv[2];
const source = process.argv[3] || 'release';
if (!destination) throw new Error('Укажите каталог config/updates сервера.');
const key = await readFile(process.env.SPEKTR_UPDATE_KEY || '.secrets/updates.pem');
if (createPublicKey(key).export({ type: 'spki', format: 'pem' }) !== updateKey) {
  throw new Error('Ключ подписи не соответствует клиенту.');
}
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
if (!/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(version)) throw new Error('Ожидается версия X.Y.Z');
await mkdir(destination, { recursive: true });
const pending = [];
for (const variant of ['portable', 'setup']) {
  const filename = variant === 'setup' ? 'Spektr-Setup-' + version + '-x64.exe' : 'Spektr.exe';
  const base = join(destination, variant);
  const path = base + '-' + version + '.exe';
  await copyFile(join(source, filename), path + '.tmp');
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path + '.tmp')) {
    size += chunk.length;
    hash.update(chunk);
  }
  const manifest = Buffer.from(JSON.stringify({ variant, version, size, sha256: hash.digest('hex') }));
  await writeFile(base + '.tmp', JSON.stringify({
    manifest: manifest.toString('base64'), signature: sign(null, manifest, key).toString('base64'),
  }));
  await rename(path + '.tmp', path);
  pending.push(base);
}
for (const base of pending) await rename(base + '.tmp', base + '.json');
console.log('Опубликовано обновление Spektr ' + version);
