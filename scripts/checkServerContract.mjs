import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LOCAL_DOCKER, MAX_GRPC_REQUEST_BYTES } from '../src/main/config/transport.js';
import { ruleLimits } from '../src/shared/config/ruleCatalog.js';
import { captureLimits } from '../src/shared/config/capture.js';

const server = process.argv[2];
if (!server) throw new Error('Укажите путь к исходникам сервера, например npm run check:contract -- ../spektr-server');

const config = file => import(pathToFileURL(resolve(server, 'src/config', file)));
const { grpcLimits } = await config('network.js');
const { ruleCatalogLimits, captureLimits: serverCaptureLimits } = await config('telegram.js');
assert.deepEqual(captureLimits, serverCaptureLimits, 'Лимиты сценариев сбора различаются');
assert.equal(MAX_GRPC_REQUEST_BYTES, grpcLimits.maxRequestBytes, 'Лимиты размера gRPC-запроса различаются');
assert.equal(ruleLimits.maxBatchEntries, ruleCatalogLimits.maxBatchEntries, 'Лимиты пакета импорта различаются');
await access(resolve(server, LOCAL_DOCKER.approvalScript));
console.log('Лимиты gRPC и импорта совпадают. Скрипт подтверждения устройства найден.');
