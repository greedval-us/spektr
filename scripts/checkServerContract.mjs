import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LOCAL_DOCKER, MAX_GRPC_REQUEST_BYTES } from '../src/main/config/transport.js';
import { ruleLimits } from '../src/shared/config/ruleCatalog.js';
import { matchKinds, TELEGRAM_LIMIT } from '../src/shared/config/telegram.js';
import { captureFilters, captureLimits, membershipKinds } from '../src/shared/config/capture.js';

const server = process.argv[2];
if (!server) throw new Error('Укажите путь к исходникам сервера, например npm run check:contract -- ../spektr-server');

const config = file => import(pathToFileURL(resolve(server, 'src/config', file)));
const { grpcLimits } = await config('network.js');
const { ruleCatalogLimits, captureLimits: serverCaptureLimits, telegramPages, telegramConfig,
  matchKinds: serverMatchKinds, maxMatchViewIds } = await config('telegram.js');
const { membershipFilters } = await config('membership-filters.js');
assert.deepEqual(membershipFilters.kind, ['', ...Object.values(membershipKinds)], 'Типы чатов различаются');
assert.deepEqual(membershipFilters.capture, ['', ...Object.values(captureFilters)], 'Фильтры сбора различаются');
const local = new URL('../proto/spektr/v1/', import.meta.url);
const remote = resolve(server, 'proto/spektr/v1');
const schemas = async dir => (await readdir(dir)).filter(file => file.endsWith('.proto')).sort();
const files = await schemas(local);
assert.deepEqual(files, await schemas(remote), 'Списки файлов gRPC различаются');
for (const file of files) {
  const normalize = async path => (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
  assert.equal(await normalize(new URL(file, local)), await normalize(resolve(remote, file)), file + ' различается');
}
assert.deepEqual(captureLimits, serverCaptureLimits, 'Лимиты сценариев сбора различаются');
assert.deepEqual(matchKinds, serverMatchKinds, 'Типы совпадений различаются');
assert.equal(TELEGRAM_LIMIT.maxMatchViewIds, maxMatchViewIds, 'Лимиты отметок просмотра различаются');
assert.equal(TELEGRAM_LIMIT.maxPageSize, telegramPages.maxSize, 'Максимальные размеры страниц различаются');
assert.equal(TELEGRAM_LIMIT.maxLoginRetrySeconds, telegramConfig.maxFloodWaitSeconds, 'Лимиты ожидания входа различаются');
assert.equal(TELEGRAM_LIMIT.accountNameBytes, telegramConfig.maxAccountNameLength, 'Лимиты имени сессии различаются');
assert.equal(TELEGRAM_LIMIT.phoneNumberBytes, telegramConfig.maxPhoneNumberBytes, 'Лимиты номера телефона различаются');
assert.equal(TELEGRAM_LIMIT.loginAnswerBytes, telegramConfig.maxChallengeAnswerBytes, 'Лимиты ответа при входе различаются');
assert.equal(MAX_GRPC_REQUEST_BYTES, grpcLimits.maxRequestBytes, 'Лимиты размера gRPC-запроса различаются');
assert.equal(ruleLimits.maxBatchEntries, ruleCatalogLimits.maxBatchEntries, 'Лимиты пакета импорта различаются');
await access(resolve(server, LOCAL_DOCKER.approvalScript));
console.log('Схемы gRPC, фильтры и лимиты совпадают. Скрипт подтверждения устройства найден.');
