import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import grpc from '@grpc/grpc-js';
import { createLogin } from '../src/main/grpc/login.js';
import { telegramMessages } from '../src/main/resources/telegram.js';

const start = { accountName: 'reader', phoneNumber: '+15555550100' };
const connected = { accountName: 'reader', userId: '90210' };
const ok = { code: grpc.status.OK };

function exchange() {
  const finished = [];
  const stream = Object.assign(new EventEmitter(), { write() {}, end() {}, cancel() {} });
  const login = createLogin(stream, 1000, error => finished.push(error));
  return { stream, login, finished, first: login.start(start) };
}

test('a missing or unsupported login payload fails once, even after a late OK status', async () => {
  for (const event of [
    { payload: 'challenge', challenge: null },
    { payload: 'challenge', challenge: { kind: 'UNSPECIFIED' } },
    { payload: 'connected', connected: null },
  ]) {
    const { stream, finished, first } = exchange();
    stream.emit('data', event);
    stream.emit('status', ok);
    await assert.rejects(first, { message: telegramMessages.unknownLoginStep });
    assert.equal(finished.length, 1);
  }
});

test('a connected event requires a successful final status and cannot override a failure', async () => {
  const { stream, first, finished } = exchange();
  stream.emit('data', { payload: 'connected', connected });
  assert.deepEqual(finished, []);
  stream.emit('status', { code: grpc.status.UNAVAILABLE });
  stream.emit('status', ok);
  await assert.rejects(first, { publicCode: 'UNAVAILABLE' });
  assert.equal(finished.length, 1);
});

test('answers require a challenge, and duplicate answers cannot replace the outstanding exchange', async () => {
  const { stream, first, login, finished } = exchange();
  const invalid = { message: telegramMessages.waitLoginStep };
  assert.throws(() => login.answer('early'), invalid);
  stream.emit('data', { payload: 'challenge', challenge: { kind: 'PASSWORD' } });
  assert.deepEqual(await first, { challenge: { kind: 'PASSWORD' } });
  const pending = login.answer('first');
  assert.throws(() => login.answer('second'), invalid);
  stream.emit('data', { payload: 'connected', connected });
  stream.emit('status', ok);
  assert.deepEqual(await pending, { connected });
  assert.deepEqual(finished, [undefined]);
});
