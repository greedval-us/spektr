import { DEFAULT_GRPC_PORT, isValidTls, requiresTls } from '../../shared/config/network.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint } from '../connection/endpoint.js';
import { credentialsRejected } from '../connection/grpcClient.js';

/** @param {import('./client.js').ClientStore} store */
export function createSavedAccess(store) {
  /** @type {(import('../connection/ports.ts').ServerTarget & {requiresToken: boolean, message: string}) | undefined} */
  let issue;
  /** @type {Promise<import('../connection/ports.ts').AccessState> | undefined} */
  let restoring;

  /** @param {import('../../shared/connection.ts').Endpoint | null} endpoint */
  function read(endpoint) {
    if (!endpoint) return null;
    const saved = store.readServerCredentials?.();
    return saved && matchesEndpoint(saved, endpoint) && isValidTls(saved.ip, saved.tls) ? saved : null;
  }

  /** @param {import('../../shared/connection.ts').Endpoint | null} endpoint @param {import('../connection/ports.ts').ServerTarget | undefined} target @param {boolean} verified @param {import('../connection/ports.ts').Profile} [snapshot] */
  function describe(endpoint, target, verified, snapshot) {
    const saved = snapshot ? snapshot.target : read(endpoint);
    const options = target ?? issue ?? saved;
    const ip = endpoint?.ip ?? '';
    return {
      configured: verified, ip, port: options?.port ?? DEFAULT_GRPC_PORT, tls: options?.tls ?? requiresTls(ip),
      remembered: (snapshot?.remembered ?? Boolean(saved)) && !issue?.requiresToken, restoreError: issue?.message ?? '',
    };
  }

  /** @param {import('../connection/ports.ts').ServerTarget} target @param {string} token */
  function remember(target, token) {
    try {
      store.saveServerCredentials?.({ ...target, token });
    } catch {
      issue = { ...target, requiresToken: true, message: connectionMessages.saveFailed };
    }
  }

  /** @param {import('../connection/ports.ts').ServerTarget} target @param {unknown} error */
  function recordFailure(target, error) {
    const rejected = credentialsRejected(error && typeof error === 'object' && 'code' in error ? error.code : undefined);
    if (rejected) {
      try { store.clearServerCredentials?.(); } catch { /* The user can still replace the token manually. */ }
    }
    issue = { ...target, requiresToken: rejected,
      message: rejected ? connectionMessages.tokenRejected : connectionMessages.restoreFailed };
  }

  /** @param {import('../../shared/connection.ts').Endpoint | null} endpoint @param {boolean} hasChannel @param {(saved: import('../settings/serverProfile.js').Credentials) => Promise<import('../connection/ports.ts').AccessState>} connect */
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
    /** @param {import('../../shared/connection.ts').Endpoint | null} endpoint */
    issueForOtherEndpoint: endpoint => Boolean(issue && !matchesEndpoint(issue, endpoint)) };
}
