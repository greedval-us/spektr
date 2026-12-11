import grpc from '@grpc/grpc-js';
import { telegramMessages } from '../resources/telegram.js';
import { rpcError, TelegramError } from './errors.js';

const kinds = new Set(['PHONE_CODE', 'PASSWORD', 'EMAIL_ADDRESS', 'EMAIL_CODE']);

export function createLogin(stream, idleMs, onFinish) {
  let pending;
  let awaitingAnswer = false;
  let connected;
  let finished = false;
  let timer;

  function finish(error) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (error) pending?.reject(error);
    else pending?.resolve({ connected });
    onFinish(error);
  }

  function cancel(error = rpcError(grpc.status.CANCELLED)) {
    if (finished) return;
    finish(error);
    stream.cancel();
  }

  function resetTimer() {
    clearTimeout(timer);
    timer = setTimeout(() => cancel(rpcError(grpc.status.DEADLINE_EXCEEDED)), idleMs);
    timer.unref();
  }

  function exchange(message) {
    pending = Promise.withResolvers();
    const { promise } = pending;
    resetTimer();
    try {
      stream.write(message);
    } catch {
      cancel(rpcError(grpc.status.UNAVAILABLE));
    }
    return promise;
  }

  stream.on('data', event => {
    if (finished) return;
    if (!pending || connected) return cancel(new TelegramError(telegramMessages.invalidLoginOrder));
    if (event.payload === 'challenge' && kinds.has(event.challenge.kind)) {
      awaitingAnswer = true;
      pending.resolve({ challenge: { kind: event.challenge.kind } });
      pending = undefined;
      resetTimer();
    } else if (event.payload === 'connected' && event.connected.accountName && event.connected.userId) {
      connected = { accountName: event.connected.accountName, userId: event.connected.userId };
      stream.end();
    } else {
      cancel(new TelegramError(telegramMessages.unknownLoginStep));
    }
  });
  stream.on('error', error => finish(rpcError(error.code, 'createSession', error.metadata)));
  stream.on('status', status => {
    if (status.code !== grpc.status.OK) finish(rpcError(status.code, 'createSession', status.metadata));
    else finish(connected ? undefined : new TelegramError(telegramMessages.incompleteLogin));
  });

  return {
    start: start => exchange({ start }),
    answer(value) {
      if (!awaitingAnswer) throw new TelegramError(telegramMessages.waitLoginStep);
      awaitingAnswer = false;
      return exchange({ answer: { value } });
    },
    cancel,
  };
}
