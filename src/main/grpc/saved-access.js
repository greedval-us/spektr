import { DEFAULT_GRPC_PORT, isValidTls, requiresTls } from '../../shared/config/network.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint } from '../connection/endpoint.js';
import { credentialsRejected } from '../connection/grpcClient.js';

export function createSavedAccess(store) {
  let issue;
  let restoring;

  function read(endpoint) {
    if (!endpoint) return null;
    const saved = store.readServerCredentials?.();
    return matchesEndpoint(saved, endpoint) && isValidTls(saved.ip, saved.tls) ? saved : null;
  }

  function describe(endpoint, target, verified, snapshot) {
    const saved = snapshot ? snapshot.target : read(endpoint);
    const options = target ?? issue ?? saved;
    const ip = endpoint?.ip ?? '';
    return {
      configured: verified, ip, port: options?.port ?? DEFAULT_GRPC_PORT, tls: options?.tls ?? requiresTls(ip),
      remembered: (snapshot?.remembered ?? Boolean(saved)) && !issue?.requiresToken, restoreError: issue?.message ?? '',
    };
  }

  function remember(target, token) {
    try {
      store.saveServerCredentials?.({ ...target, token });
    } catch {
      issue = { ...target, requiresToken: true, message: connectionMessages.saveFailed };
    }
  }

  function recordFailure(target, error) {
    const rejected = credentialsRejected(error.code);
    if (rejected) {
      try { store.clearServerCredentials(); } catch { /* The user can still replace the token manually. */ }
    }
    issue = { ...target, requiresToken: rejected,
      message: rejected ? connectionMessages.tokenRejected : connectionMessages.restoreFailed };
  }

  function restore(endpoint, hasChannel, connect) {
    if (restoring) return restoring;
    if (hasChannel || issue?.requiresToken) return;
    const saved = read(endpoint);
    if (!saved) return;
    const work = connect(saved).finally(() => {
      if (restoring === work) restoring = undefined;
    });
    restoring = work;
    return work;
  }

  function reset() {
    issue = undefined;
    restoring = undefined;
  }

  return { describe, remember, recordFailure, restore, reset,
    issueForOtherEndpoint: endpoint => Boolean(issue && !matchesEndpoint(issue, endpoint)) };
}
