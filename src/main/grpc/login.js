// @ts-check
/** @import { ConnectedSession, LoginApi, LoginStep } from '../../shared/desktop.ts' */
/** @import { WireInput, WireOutput } from './wire.ts' */
import grpc from '@grpc/grpc-js';
import { telegramMessages } from '../resources/telegram.js';
import { rpcError, TelegramError } from './errors.js';
import { challengeKinds } from './protocol.js';

/** @typedef {WireInput<'createSession'>} LoginRequest */
/** @typedef {WireOutput<'createSession'>} LoginEvent */
/** @typedef {grpc.ClientDuplexStream<LoginRequest, LoginEvent>} LoginStream */
/** @typedef {PromiseWithResolvers<LoginStep>} Exchange */
/** @typedef {{phase: 'idle' | 'challenge' | 'finished'}
 *   | {phase: 'waiting', pending: Exchange}
 *   | {phase: 'connected', pending: Exchange, session: ConnectedSession}} LoginState */

/** @param {string | undefined} kind @returns {kind is NonNullable<LoginStep['challenge']>['kind']} */
function isChallenge(kind) {
  return kind !== undefined && challengeKinds.has(kind);
}

/**
 * @param {LoginStream} stream
 * @param {number} idleMs
 * @param {(error?: TelegramError) => void} onFinish
 */
export function createLogin(stream, idleMs, onFinish) {
  /** @type {LoginState} */
  let state = { phase: 'idle' };
  /** @type {NodeJS.Timeout | undefined} */
  let timer;

  /** @param {TelegramError} [error] */
  function finish(error) {
    if (state.phase === 'finished') return;
    const previous = state;
    state = { phase: 'finished' };
    clearTimeout(timer);
    // gRPC can still report a failure after delivering the connected frame.
    if (!error && previous.phase === 'connected') {
      previous.pending.resolve({ connected: previous.session });
      return onFinish();
    }
    const failure = error ?? new TelegramError(telegramMessages.incompleteLogin);
    if ('pending' in previous) previous.pending.reject(failure);
    onFinish(failure);
  }

  function cancel(error = rpcError(grpc.status.CANCELLED)) {
    if (state.phase === 'finished') return;
    finish(error);
    stream.cancel();
  }

  function resetTimer() {
    clearTimeout(timer);
    timer = setTimeout(() => cancel(rpcError(grpc.status.DEADLINE_EXCEEDED)), idleMs);
    timer.unref();
  }

  /** @param {LoginRequest} message */
  function exchange(message) {
    /** @type {Exchange} */
    const pending = Promise.withResolvers();
    state = { phase: 'waiting', pending };
    resetTimer();
    try {
      stream.write(message);
    } catch {
      cancel(rpcError(grpc.status.UNAVAILABLE));
    }
    return pending.promise;
  }

  /** @param {LoginEvent} event */
  function receive({ payload, challenge, connected }) {
    if (state.phase === 'finished') return;
    if (state.phase !== 'waiting') return cancel(new TelegramError(telegramMessages.invalidLoginOrder));
    const { pending } = state;
    const kind = challenge?.kind;
    if (payload === 'challenge' && isChallenge(kind)) {
      state = { phase: 'challenge' };
      pending.resolve({ challenge: { kind } });
      resetTimer();
    } else if (payload === 'connected' && connected?.accountName && connected.userId) {
      const { accountName, userId } = connected;
      state = { phase: 'connected', pending, session: { accountName, userId } };
      stream.end();
    } else {
      cancel(new TelegramError(telegramMessages.unknownLoginStep));
    }
  }

  /** @param {grpc.ServiceError} error */
  function fail({ code, metadata }) {
    finish(rpcError(code, 'createSession', metadata));
  }

  stream.on('data', receive);
  stream.on('error', fail);
  stream.on('status', status => {
    finish(status.code === grpc.status.OK ? undefined : rpcError(status.code, 'createSession', status.metadata));
  });

  return {
    /** @param {Parameters<LoginApi['startLogin']>[0]} credentials */
    start(credentials) {
      if (state.phase !== 'idle') throw new TelegramError(telegramMessages.loginActive);
      return exchange({ start: credentials });
    },
    /** @param {string} value */
    answer(value) {
      if (state.phase !== 'challenge') throw new TelegramError(telegramMessages.waitLoginStep);
      return exchange({ answer: { value } });
    },
    cancel,
  };
}
