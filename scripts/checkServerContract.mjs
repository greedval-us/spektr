import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { access, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const server = process.argv[2];
if (!server) throw new Error('Укажите путь к исходникам сервера, например npm run check:contract -- ../spektr-server');

const normalize = async path => (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
async function checkFiles(relative, source, extension) {
  const local = new URL('../' + relative + '/', import.meta.url);
  const remote = resolve(server, source);
  const list = async dir => (await readdir(dir)).filter(file => file.endsWith(extension)).sort();
  const files = await list(local);
  assert.deepEqual(files, await list(remote), 'Разные списки файлов в ' + relative);
  for (const file of files) {
    const from = await normalize(resolve(remote, file));
    const to = new URL(file, local);
    if (process.argv.includes('--sync') && await normalize(to) !== from) await writeFile(to, from);
    assert.equal(await normalize(to), from, relative + '/' + file + ' различается');
  }
}
await checkFiles('proto/spektr/v1', 'proto/spektr/v1', '.proto');
await checkFiles('src/shared/contracts', 'src/contracts', '.js');
await checkFiles('src/shared/contracts', 'src/contracts', '.ts');
for (const archive of ['russian.zip', 'wiktionary.gz']) {
  const remoteDictionary = await readFile(resolve(server, 'src/contracts', archive));
  const localDictionary = new URL('../src/shared/contracts/' + archive, import.meta.url);
  if (process.argv.includes('--sync')) await writeFile(localDictionary, remoteDictionary);
  assert.ok((await readFile(localDictionary)).equals(remoteDictionary), 'Версии словаря различаются в ' + archive);
}

// Load the client only after an optional sync, with the new values.
const { APPROVAL_CODE_BYTES, APPROVAL_CODE_PATTERN, ENROLLMENT_PROOF_BYTES, ENROLLMENT_PROOF_PATTERN,
  LOCAL_DOCKER, MAX_GRPC_REQUEST_BYTES, MAX_GRPC_RESPONSE_BYTES } = await import('../src/main/config/transport.js');
const { ruleLimits } = await import('../src/shared/config/ruleCatalog.js');
const { ACCOUNT_NAME_PATTERN, matchKinds, TELEGRAM_LIMIT } = await import('../src/shared/config/telegram.js');
const { captureFilters, captureLimits, membershipKinds } = await import('../src/shared/config/capture.js');

const config = file => import(pathToFileURL(resolve(server, 'src/config', file)));
const { healthEndpoint } = await import('../src/shared/contracts/transport.js');
const { databaseTimeouts } = await config('database.js');
assert.ok(databaseTimeouts.healthMs > 0 && databaseTimeouts.healthMs < healthEndpoint.timeoutMs,
  'Проверка БД должна завершаться раньше таймаута HTTP-клиента');
// Exercise the real HTTP pair without starting PostgreSQL or touching the saved profile.
async function checkHealthContract() {
  const { createHealthServer } = await import(pathToFileURL(resolve(server, 'src/http/health.js')));
  const { createServerConnection } = await import('../src/main/connection/connection.js');
  let stalled = false;
  const database = Object.assign(new EventEmitter(), { query: async () => {}, release() {} });
  const http = createHealthServer({ connect: () => stalled ? new Promise(() => {}) : Promise.resolve(database) });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  try {
    const endpoint = { ip: '127.0.0.1', port: http.address().port };
    const client = createServerConnection({ readServerEndpoint: () => endpoint });
    assert.equal((await client.read()).status, 'connected');
    stalled = true;
    assert.equal((await client.read()).status, 'database_unavailable');
  } finally {
    http.close();
  }
}
await checkHealthContract();

const { grpcConfig } = await import(pathToFileURL(resolve(server, 'src/grpc/config.js')));
const { requiresTls } = await import('../src/shared/config/network.js');
for (const host of ['127.0.0.1', '127.42.0.9', '::1', '0:0:0:0:0:0:0:1', '::', '192.0.2.8', '2001:db8::1']) {
  const config = grpcConfig({ GRPC_HOST: host, GRPC_TOKEN: 'a'.repeat(64) }, '');
  if (requiresTls(host)) await assert.rejects(config, /TLS/);
  else assert.equal((await config).host, host);
}

const enrollment = await config('client-access.js');
assert.equal(APPROVAL_CODE_BYTES, enrollment.APPROVAL_CODE_BYTES, 'Размеры кода подтверждения различаются');
assert.deepEqual(APPROVAL_CODE_PATTERN, enrollment.APPROVAL_CODE_PATTERN, 'Форматы кода подтверждения различаются');
assert.equal(ENROLLMENT_PROOF_BYTES, enrollment.ENROLLMENT_PROOF_BYTES, 'Размеры секрета устройства различаются');
assert.deepEqual(ENROLLMENT_PROOF_PATTERN, enrollment.ENROLLMENT_PROOF_PATTERN, 'Форматы секрета устройства различаются');
const { grpcLimits } = await config('network.js');
assert.equal(MAX_GRPC_RESPONSE_BYTES, grpcLimits.maxFeedPageBytes, 'Лимиты ответа ленты различаются');
const { ruleCatalogLimits, captureLimits: serverCaptureLimits, telegramPages, telegramConfig,
  matchKinds: serverMatchKinds, maxMatchViewIds, maxReferenceCodeUnits, maxTargetBatchEntries } = await config('telegram.js');
// This CI job checks out both repositories before installing dependencies.
const { isValidAccountName } = await import(pathToFileURL(resolve(server, 'src/contracts/telegram.js')));
const clientName = new RegExp(`^(?:${ACCOUNT_NAME_PATTERN})$`, 'v');
for (const name of ['work', 'a-b_c', '9', 'a'.repeat(64), 'a'.repeat(65), '', '-a', 'A', 'con', 'prn', 'aux',
  'nul', 'com1', 'com9', 'lpt5', 'com10', 'aux1', 'work.session', 'юзер']) {
  assert.equal(clientName.test(name), isValidAccountName(name), `Проверка имени сессии различается для «${name}»`);
}
const { membershipFilters } = await config('membership-filters.js');
assert.deepEqual(membershipFilters.kind, ['', ...Object.values(membershipKinds)], 'Типы чатов различаются');
assert.deepEqual(membershipFilters.capture, ['', ...Object.values(captureFilters)], 'Фильтры сбора различаются');
assert.deepEqual(captureLimits, serverCaptureLimits, 'Лимиты сценариев сбора различаются');
assert.deepEqual(matchKinds, serverMatchKinds, 'Типы совпадений различаются');
assert.equal(TELEGRAM_LIMIT.maxMatchViewIds, maxMatchViewIds, 'Лимиты отметок просмотра различаются');
assert.equal(TELEGRAM_LIMIT.targetReferenceCodeUnits, maxReferenceCodeUnits, 'Лимиты длины ссылки различаются');
assert.equal(TELEGRAM_LIMIT.maxTargetBatchEntries, maxTargetBatchEntries, 'Лимиты пакета ссылок различаются');
assert.equal(TELEGRAM_LIMIT.maxPageSize, telegramPages.maxSize, 'Максимальные размеры страниц различаются');
assert.equal(TELEGRAM_LIMIT.maxLoginRetrySeconds, telegramConfig.maxFloodWaitSeconds, 'Лимиты ожидания входа различаются');
assert.equal(TELEGRAM_LIMIT.accountNameBytes, telegramConfig.maxAccountNameLength, 'Лимиты имени сессии различаются');
assert.equal(TELEGRAM_LIMIT.phoneNumberBytes, telegramConfig.maxPhoneNumberBytes, 'Лимиты номера телефона различаются');
assert.equal(TELEGRAM_LIMIT.loginAnswerBytes, telegramConfig.maxChallengeAnswerBytes, 'Лимиты ответа при входе различаются');
assert.equal(MAX_GRPC_REQUEST_BYTES, grpcLimits.maxRequestBytes, 'Лимиты размера gRPC-запроса различаются');
assert.equal(ruleLimits.maxBatchEntries, ruleCatalogLimits.maxBatchEntries, 'Лимиты пакета импорта различаются');
assert.equal(ruleLimits.maxOffset, ruleCatalogLimits.maxOffset, 'Лимиты смещения различаются');
assert.equal(ruleLimits.maxPageSize, telegramPages.maxSize, 'Размеры страниц каталога различаются');
await access(resolve(server, LOCAL_DOCKER.approvalScript));
console.log('Проверка HTTP прошла. Схемы gRPC, общие правила, фильтры и лимиты совпадают. Скрипт подтверждения устройства найден.');
