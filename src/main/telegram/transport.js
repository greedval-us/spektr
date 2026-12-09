import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { DEFAULT_GRPC_PORT, isValidPort } from '../../shared/config/network.js';
import { REQUEST_TIMEOUT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { isLoopback, matchesEndpoint, validServerToken } from '../server/endpoint.js';
import { createGrpcClient, credentialsRejected } from '../server/grpcClient.js';
import { rpcError, TelegramError } from './errors.js';

const protoFile = fileURLToPath(new URL('../../../proto/spektr/v1/telegram_sessions.proto', import.meta.url));
const definition = loader.loadSync(protoFile, { oneofs: true, defaults: true, enums: String, longs: String });
const { TelegramSessions } = grpc.loadPackageDefinition(definition).spektr.v1;

export function createTelegramTransport(store, cancelLogin) {
  let channel;
  let restoring;
  let connectionIssue;

  function reset() {
    restoring = undefined;
    connectionIssue = undefined;
    cancelLogin();
    if (channel) {
      const previous = channel;
      channel = undefined;
      for (const call of previous.calls) call.cancel();
      previous.client.close();
    }
  }

  function refreshEndpoint() {
    const endpoint = store.readServerEndpoint();
    if ((channel && !matchesEndpoint(channel, endpoint)) || (connectionIssue && !matchesEndpoint(connectionIssue, endpoint))) reset();
    return endpoint;
  }

  function savedFor(endpoint) {
    if (!endpoint) return null;
    const saved = store.readServerCredentials?.();
    return matchesEndpoint(saved, endpoint) && (saved.tls || isLoopback(saved.ip)) ? saved : null;
  }

  function state() {
    const endpoint = refreshEndpoint();
    const ip = endpoint?.ip ?? '';
    const saved = savedFor(endpoint);
    const options = channel ?? connectionIssue ?? saved;
    return {
      configured: channel?.verified ?? false, ip, port: options?.port ?? DEFAULT_GRPC_PORT,
      tls: options?.tls ?? !isLoopback(ip),
      remembered: Boolean(saved) && !connectionIssue?.requiresToken, restoreError: connectionIssue?.message ?? '',
    };
  }

  function activeChannel() {
    refreshEndpoint();
    if (!channel?.verified) throw new TelegramError(connectionMessages.connectFirst);
    return channel;
  }

  async function unary(method, request, current = activeChannel(), timeoutMs = REQUEST_TIMEOUT.unaryMs) {
    let call;
    try {
      const result = await new Promise((resolve, reject) => {
        call = current.client[method](request, current.metadata, { deadline: Date.now() + timeoutMs },
          (error, response) => error ? reject(rpcError(error.code, method, error.metadata)) : resolve(response));
        current.calls.add(call);
      });
      refreshEndpoint();
      if (current !== channel) throw rpcError(grpc.status.CANCELLED);
      return result;
    } finally {
      current.calls.delete(call);
    }
  }

  async function connect(options, fromStorage) {
    const endpoint = refreshEndpoint();
    if (!isIP(endpoint?.ip ?? '')) throw new TelegramError(connectionMessages.missingIp);
    const { port = DEFAULT_GRPC_PORT, token, tls = !isLoopback(endpoint.ip) } = options ?? {};
    if (!isValidPort(port)) throw new TelegramError(connectionMessages.invalidPort);
    if (typeof tls !== 'boolean' || (!tls && !isLoopback(endpoint.ip))) {
      throw new TelegramError(connectionMessages.tlsRequired);
    }
    if (!validServerToken(token)) throw new TelegramError(connectionMessages.invalidToken);
    reset();
    const metadata = new grpc.Metadata();
    metadata.set('authorization', 'Bearer ' + token);
    const client = createGrpcClient(TelegramSessions, { ip: endpoint.ip, port, tls });
    const current = { client, metadata, calls: new Set(), ip: endpoint.ip, healthPort: endpoint.port, port, tls, verified: false };
    channel = current;
    try {
      await unary('listSessions', {}, current);
      refreshEndpoint();
      if (channel !== current) throw rpcError(grpc.status.CANCELLED);
      current.verified = true;
    } catch (error) {
      refreshEndpoint();
      if (channel !== current) {
        if (fromStorage) return state();
        throw rpcError(grpc.status.CANCELLED);
      }
      reset();
      if (!fromStorage) throw error;
      const rejected = credentialsRejected(error.code);
      if (rejected) {
        try { store.clearServerCredentials(); } catch { /* Still allow token replacement in this window. */ }
      }
      connectionIssue = {
        ip: endpoint.ip, healthPort: endpoint.port, port, tls, requiresToken: rejected,
        message: rejected ? connectionMessages.tokenRejected : connectionMessages.restoreFailed,
      };
      return state();
    }
    if (!fromStorage && store.saveServerCredentials) {
      try {
        store.saveServerCredentials({ ip: endpoint.ip, healthPort: endpoint.port, port, tls, token });
      } catch {
        connectionIssue = {
          ip: endpoint.ip, healthPort: endpoint.port, port, tls, requiresToken: true,
          message: connectionMessages.saveFailed,
        };
      }
    }
    return state();
  }

  function restore() {
    const endpoint = refreshEndpoint();
    if (restoring) return restoring;
    const saved = savedFor(endpoint);
    if (!saved || channel || connectionIssue?.requiresToken) return Promise.resolve(state());
    const pending = connect(saved, true).finally(() => {
      if (restoring === pending) restoring = undefined;
    });
    restoring = pending;
    return pending;
  }

  return {
    state, configure: options => connect(options, false), restore, reset, refreshEndpoint,
    activeChannel, unary, isCurrent: current => current === channel,
  };
}
