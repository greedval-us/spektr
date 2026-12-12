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

class LoginSession {
  #stream;
  #idleMs;
  #onFinish;
  /** @type {LoginState} */
  #state = { phase: 'idle' };
  /** @type {NodeJS.Timeout | undefined} */
  #timer;

  /** @param {LoginStream} stream @param {number} idleMs @param {(error?: TelegramError) => void} onFinish */
  constructor(stream, idleMs, onFinish) {
    this.#stream = stream;
    this.#idleMs = idleMs;
    this.#onFinish = onFinish;
    stream.on('data', event => this.#receive(event));
    stream.on('error', (/** @type {grpc.ServiceError} */ error) =>
      this.#finish(rpcError(error.code, 'createSession', error.metadata)));
    stream.on('status', status => {
      this.#finish(status.code === grpc.status.OK ? undefined : rpcError(status.code, 'createSession', status.metadata));
    });
  }

  /** @param {Parameters<LoginApi['startLogin']>[0]} credentials */
  start(credentials) {
    if (this.#state.phase !== 'idle') throw new TelegramError(telegramMessages.loginActive);
    return this.#exchange({ start: credentials });
  }

  /** @param {string} value */
  answer(value) {
    if (this.#state.phase !== 'challenge') throw new TelegramError(telegramMessages.waitLoginStep);
    return this.#exchange({ answer: { value } });
  }

  /** @param {TelegramError} [error] */
  #finish(error) {
    if (this.#state.phase === 'finished') return;
    const previous = this.#state;
    this.#state = { phase: 'finished' };
    clearTimeout(this.#timer);
    // gRPC can still report a failure after delivering the connected frame.
    if (!error && previous.phase === 'connected') {
      previous.pending.resolve({ connected: previous.session });
      return this.#onFinish();
    }
    const failure = error ?? new TelegramError(telegramMessages.incompleteLogin);
    if ('pending' in previous) previous.pending.reject(failure);
    this.#onFinish(failure);
  }

  cancel(error = rpcError(grpc.status.CANCELLED)) {
    if (this.#state.phase === 'finished') return;
    this.#finish(error);
    this.#stream.cancel();
  }

  #resetTimer() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.cancel(rpcError(grpc.status.DEADLINE_EXCEEDED)), this.#idleMs);
    this.#timer.unref();
  }

  /** @param {LoginRequest} message */
  #exchange(message) {
    /** @type {Exchange} */
    const pending = Promise.withResolvers();
    this.#state = { phase: 'waiting', pending };
    this.#resetTimer();
    try {
      this.#stream.write(message);
    } catch {
      this.cancel(rpcError(grpc.status.UNAVAILABLE));
    }
    return pending.promise;
  }

  /** @param {LoginEvent} event */
  #receive({ payload, challenge, connected }) {
    if (this.#state.phase === 'finished') return;
    if (this.#state.phase !== 'waiting') return this.cancel(new TelegramError(telegramMessages.invalidLoginOrder));
    const { pending } = this.#state;
    const kind = challenge?.kind;
    if (payload === 'challenge' && isChallenge(kind)) {
      this.#state = { phase: 'challenge' };
      pending.resolve({ challenge: { kind } });
      this.#resetTimer();
    } else if (payload === 'connected' && connected?.accountName && connected.userId) {
      const { accountName, userId } = connected;
      this.#state = { phase: 'connected', pending, session: { accountName, userId } };
      this.#stream.end();
    } else {
      this.cancel(new TelegramError(telegramMessages.unknownLoginStep));
    }
  }
}

/** @param {LoginStream} stream @param {number} idleMs @param {(error?: TelegramError) => void} onFinish */
export function createLogin(stream, idleMs, onFinish) {
  return new LoginSession(stream, idleMs, onFinish);
}
