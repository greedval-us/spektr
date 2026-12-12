import { isIP } from 'node:net';
import grpc from '@grpc/grpc-js';
import { ChannelSession } from './channelSession.js';
import { DEFAULT_GRPC_PORT, isValidPort, isValidTls, requiresTls } from '../../shared/config/network.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint, validServerToken } from '../connection/endpoint.js';
import { createTelegramChannel } from './channel.js';
import { rpcError, TelegramError } from './errors.js';
import { createSavedAccess } from './saved-access.js';

function connectionParameters(endpoint, options) {
  if (!isIP(endpoint?.ip ?? '')) throw TelegramError.invalidInput(connectionMessages.missingIp);
  const { port = DEFAULT_GRPC_PORT, tls = requiresTls(endpoint.ip), token } = options ?? {};
  if (!isValidPort(port)) throw TelegramError.invalidInput(connectionMessages.invalidPort);
  if (!isValidTls(endpoint.ip, tls)) throw TelegramError.invalidInput(connectionMessages.tlsRequired);
  if (!validServerToken(token)) throw TelegramError.invalidInput(connectionMessages.invalidToken);
  return { target: { ip: endpoint.ip, healthPort: endpoint.port, port, tls }, token };
}

export function createTelegramTransport(store, cancelLogin, openChannel = createTelegramChannel) {
  const savedAccess = createSavedAccess(store);
  const session = new ChannelSession(() => store.serverEndpointRevision?.(), () => {
    savedAccess.reset();
    cancelLogin();
  });
  const { reset, activeChannel, unary, probe } = session;

  function refreshEndpoint(snapshot) {
    const channel = session.current;
    const endpoint = snapshot ? snapshot.endpoint : store.readServerEndpoint();
    if ((channel && !matchesEndpoint(channel.target, endpoint)) || savedAccess.issueForOtherEndpoint(endpoint)) reset();
    return endpoint;
  }

  function state(snapshot) {
    if (snapshot?.revision !== store.serverEndpointRevision?.()) snapshot = undefined;
    const endpoint = refreshEndpoint(snapshot);
    return savedAccess.describe(endpoint, session.current?.target, session.verified, snapshot);
  }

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
    state, configure: options => connect(options, false), restore, reset, refreshEndpoint, probe,
    activeChannel, unary, isCurrent: current => current === session.current,
  };
}
