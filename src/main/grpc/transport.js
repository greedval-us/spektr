import { isIP } from 'node:net';
import grpc from '@grpc/grpc-js';
import { ChannelSession } from './channelSession.js';
import { DEFAULT_GRPC_PORT, isValidPort, isValidTls, requiresTls } from '../../shared/config/network.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint, validServerToken } from '../connection/endpoint.js';
import { createTelegramChannel } from './channel.js';
import { rpcError, TelegramError } from './errors.js';
import { createSavedAccess } from './saved-access.js';

/** @param {import('../../shared/connection.ts').Endpoint | null} endpoint @param {Parameters<import('../connection/ports.ts').Transport['configure']>[0]} options */
function connectionParameters(endpoint, options) {
  if (!endpoint || !isIP(endpoint.ip)) throw TelegramError.invalidInput(connectionMessages.missingIp);
  if (!options) throw TelegramError.invalidInput(connectionMessages.invalidToken);
  const { port = DEFAULT_GRPC_PORT, tls = requiresTls(endpoint.ip), token } = options;
  if (!isValidPort(port)) throw TelegramError.invalidInput(connectionMessages.invalidPort);
  if (!isValidTls(endpoint.ip, tls)) throw TelegramError.invalidInput(connectionMessages.tlsRequired);
  if (!validServerToken(token)) throw TelegramError.invalidInput(connectionMessages.invalidToken);
  return { target: { ip: endpoint.ip, healthPort: endpoint.port, port, tls }, token };
}

/** @param {import('./client.js').ClientStore} store @param {() => void} cancelLogin @param {typeof createTelegramChannel} [openChannel] */
export function createTelegramTransport(store, cancelLogin, openChannel = createTelegramChannel) {
  const savedAccess = createSavedAccess(store);
  const session = new ChannelSession(() => store.serverEndpointRevision?.(), () => {
    savedAccess.reset();
    cancelLogin();
  });
  const { reset, activeChannel, unary, probe } = session;

  /** @param {import('../connection/ports.ts').Profile} [snapshot] */
  function refreshEndpoint(snapshot) {
    const channel = session.current;
    const endpoint = snapshot ? snapshot.endpoint : store.readServerEndpoint();
    if ((channel && !matchesEndpoint(channel.target, endpoint)) || savedAccess.issueForOtherEndpoint(endpoint)) reset();
    return endpoint;
  }

  /** @param {import('../connection/ports.ts').Profile} [snapshot] */
  function state(snapshot) {
    if (snapshot?.revision !== store.serverEndpointRevision?.()) snapshot = undefined;
    const endpoint = refreshEndpoint(snapshot);
    return savedAccess.describe(endpoint, session.current?.target, session.verified, snapshot);
  }

  /** @param {Parameters<import('../connection/ports.ts').Transport['configure']>[0]} options @param {boolean} fromStorage */
  async function connect(options, fromStorage) {
    const { target, token } = connectionParameters(refreshEndpoint(), options);
    reset();
    const current = openChannel(target, token);
    session.attach(current);
    try {
      await current.probe();
      refreshEndpoint();
      session.verify(current);
    } catch (error) {
      refreshEndpoint();
      if (session.current !== current) {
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
    const pending = savedAccess.restore(endpoint, Boolean(session.current), saved => connect(saved, true));
    return pending ?? Promise.resolve(state());
  }

  return {
    state,
    /** @param {Parameters<import('../connection/ports.ts').Transport['configure']>[0]} options */
    configure: options => connect(options, false), restore, reset, refreshEndpoint, probe,
    activeChannel, unary,
    /** @param {object} current */
    isCurrent: current => current === session.current,
  };
}
