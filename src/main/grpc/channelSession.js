import grpc from '@grpc/grpc-js';
import { RECONNECT, REQUEST_TIMEOUT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { rpcError, TelegramError } from './errors.js';

// A channel can be pending verification, active, or superseded. An old operation
// must never authenticate a replacement or mark it as recently responsive.
export class ChannelSession {
  /** @type {import('./wire.ts').Channel | undefined} */
  #channel;
  /** @type {number | undefined} */
  #revision;
  #verified = false;
  #lastResponse = -Infinity;
  #readRevision;
  #onReset;

  /** @param {() => number | undefined} readRevision @param {() => void} onReset */
  constructor(readRevision, onReset) {
    this.#readRevision = readRevision;
    this.#onReset = onReset;
  }

  get current() {
    if (this.#channel && this.#revision !== this.#readRevision()) this.reset();
    return this.#channel;
  }

  get verified() { return Boolean(this.current && this.#verified); }

  /** @param {import('./wire.ts').Channel} channel */
  attach(channel) {
    this.#channel = channel;
    this.#revision = this.#readRevision();
  }

  /** @param {object} channel */
  verify(channel) {
    this.#assertCurrent(channel);
    this.#verified = true;
  }

  reset = () => {
    const previous = this.#channel;
    this.#channel = undefined;
    this.#verified = false;
    this.#lastResponse = -Infinity;
    try { this.#onReset(); }
    finally { previous?.close(); }
  };

  activeChannel = () => {
    if (!this.verified || !this.#channel) throw new TelegramError(connectionMessages.connectFirst);
    return this.#channel;
  };

  /** @param {object} channel @returns {asserts channel is import('./wire.ts').Channel} */
  #assertCurrent(channel) {
    if (channel !== this.current) throw rpcError(grpc.status.CANCELLED);
  }

  /** @type {import('./wire.ts').UnaryTransport['unary']} */
  unary = async (method, request, channel = this.activeChannel(), timeoutMs) => {
    this.#assertCurrent(channel);
    const result = await channel.unary(method, request, timeoutMs);
    this.#assertCurrent(channel);
    this.#lastResponse = performance.now();
    return result;
  };

  probe = async () => {
    const channel = this.activeChannel();
    if (performance.now() - this.#lastResponse < RECONNECT.probeIntervalMs) return;
    await channel.probe(REQUEST_TIMEOUT.probeMs);
    this.#assertCurrent(channel);
  };
}
