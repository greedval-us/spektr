import { isIP } from 'node:net';
import grpc from '@grpc/grpc-js';
import { RECONNECT, REQUEST_TIMEOUT } from '../config/transport.js';
import { DEFAULT_GRPC_PORT, isValidPort, isValidTls, requiresTls } from '../../shared/config/network.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint, validServerToken } from '../server/endpoint.js';
import { createTelegramChannel } from './channel.js';
import { rpcError, TelegramError } from './errors.js';
import { createSavedAccess } from './saved-access.js';

function connectionParameters(endpoint, options) {
  if (!isIP(endpoint?.ip ?? '')) throw new TelegramError(connectionMessages.missingIp);
  const { port = DEFAULT_GRPC_PORT, tls = requiresTls(endpoint.ip), token } = options ?? {};
  if (!isValidPort(port)) throw new TelegramError(connectionMessages.invalidPort);
  if (!isValidTls(endpoint.ip, tls)) throw new TelegramError(connectionMessages.tlsRequired);
  if (!validServerToken(token)) throw new TelegramError(connectionMessages.invalidToken);
  return { target: { ip: endpoint.ip, healthPort: endpoint.port, port, tls }, token };
}

export function createTelegramTransport(store, cancelLogin) {
  const savedAccess = createSavedAccess(store);
  let channel;
  let channelRevision;
  let verified = false;
  let lastResponse = -Infinity;

  function reset() {
    savedAccess.reset();
    cancelLogin();
    const previous = channel;
    channel = undefined;
    verified = false;
    lastResponse = -Infinity;
    previous?.close();
  }

  // Settings writes invalidate a channel synchronously, even for A → B → A.
  // State/restore and the reconnect loop still pick up external profile edits.
  function checkRevision() {
    if (channel && channelRevision !== store.serverEndpointRevision?.()) reset();
  }

  function refreshEndpoint() {
    checkRevision();
    const endpoint = store.readServerEndpoint();
    if ((channel && !matchesEndpoint(channel.target, endpoint)) || savedAccess.issueForOtherEndpoint(endpoint)) reset();
    return endpoint;
  }

  function state() {
    const endpoint = refreshEndpoint();
    return savedAccess.describe(endpoint, channel?.target, verified);
  }

  function activeChannel() {
    checkRevision();
    if (!verified) throw new TelegramError(connectionMessages.connectFirst);
    return channel;
  }

  function assertCurrent(current) {
    checkRevision();
    if (current !== channel) throw rpcError(grpc.status.CANCELLED);
  }

  async function unary(method, request, current = activeChannel(), timeoutMs) {
    // Import batches can retain a channel between requests.
    assertCurrent(current);
    const result = await current.unary(method, request, timeoutMs);
    assertCurrent(current);
    lastResponse = performance.now();
    return result;
  }

  async function probe() {
    const current = activeChannel();
    if (performance.now() - lastResponse < RECONNECT.probeIntervalMs) return;
    await current.probe(REQUEST_TIMEOUT.probeMs);
    assertCurrent(current);
  }

  async function connect(options, fromStorage) {
    const { target, token } = connectionParameters(refreshEndpoint(), options);
    reset();
    const current = createTelegramChannel(target, token);
    channel = current;
    channelRevision = store.serverEndpointRevision?.();
    try {
      await current.probe();
      refreshEndpoint();
      assertCurrent(current);
      verified = true;
    } catch (error) {
      refreshEndpoint();
      if (channel !== current) {
        if (fromStorage) return state();
        throw rpcError(grpc.status.CANCELLED);
      }
      reset();
      if (!fromStorage) throw error;
      savedAccess.recordFailure(target, error);
      return state();
    }
    if (!fromStorage) savedAccess.remember(target, token);
    return state();
  }

  function restore() {
    const endpoint = refreshEndpoint();
    const pending = savedAccess.restore(endpoint, Boolean(channel), saved => connect(saved, true));
    return pending ?? Promise.resolve(state());
  }

  return {
    state, configure: options => connect(options, false), restore, reset, refreshEndpoint, probe,
    activeChannel, unary, isCurrent: current => current === channel,
  };
}
