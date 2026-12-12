// @ts-check
import { isIP } from 'node:net';
import { DEFAULT_GRPC_PORT, isValidPort, isValidTls, requiresTls } from '../../shared/config/network.js';
import { sameServerAddress, serverAddress } from '../../shared/serverAddress.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint, validServerToken } from '../connection/endpoint.js';
import { createProfileSecrets } from './profileSecrets.js';

/** @import { Endpoint } from '../../shared/connection.ts' */
/** @import { Profile, ServerTarget } from '../connection/ports.ts' */
/** @import { SafeStorage } from 'electron' */
/** @typedef {Pick<ServerTarget, 'port' | 'tls'>} Transport */
/** @typedef {ServerTarget & {token: string}} Credentials */
/** @typedef {{serverEndpoint?: Endpoint | null, serverTransport?: Transport,
 *   serverCredentials?: string, enrollmentProof?: string} & Record<string, unknown>} ProfileData */

/** @param {Partial<Transport>} transport */
function validTransport(transport) {
  return isValidPort(transport.port) && typeof transport.tls === 'boolean';
}

/** @param {Partial<Credentials> | null} credentials @param {Endpoint | null | undefined} endpoint
 *  @returns {credentials is Credentials} */
function validCredentials(credentials, endpoint) {
  return !!credentials && matchesEndpoint(credentials, endpoint) && typeof credentials.ip === 'string' && isIP(credentials.ip) !== 0 &&
    isValidPort(credentials.healthPort) && validTransport(credentials) && validServerToken(credentials.token);
}

/** @param {Endpoint} endpoint @param {Transport | null} transport @returns {ServerTarget} */
function connectionTarget(endpoint, transport) {
  return { ip: endpoint.ip, healthPort: endpoint.port, port: transport?.port ?? DEFAULT_GRPC_PORT,
    tls: transport?.tls ?? requiresTls(endpoint.ip) };
}

/** @param {Readonly<ProfileData>} data @param {Endpoint | null} endpoint
 *  @param {Transport | null} previous @param {Transport} [transport] */
function endpointUpdate(data, endpoint, previous, transport) {
  const next = { ...data, serverEndpoint: endpoint };
  // Legacy profiles use the default transport. Locked credentials may hide a different one.
  const unknownTransport = Boolean(transport && data.serverCredentials && !previous);
  const changed = !endpoint || !data.serverEndpoint || unknownTransport || !sameServerAddress(
    serverAddress(connectionTarget(data.serverEndpoint, previous)),
    serverAddress(connectionTarget(endpoint, transport ?? previous)),
  );
  if (changed) {
    delete next.serverTransport;
    delete next.serverCredentials;
    delete next.enrollmentProof;
  }
  if (endpoint && transport && !next.serverCredentials) next.serverTransport = { port: transport.port, tls: transport.tls };
  return { next, changed };
}

/** @param {{read(): ProfileData, write(data: ProfileData): void}} profile
 *  @param {Pick<SafeStorage, 'isEncryptionAvailable' | 'getSelectedStorageBackend' | 'encryptString' | 'decryptString'>} [safeStorage] */
export function createServerProfile(profile, safeStorage) {
  const secrets = createProfileSecrets(safeStorage);
  let endpointRevision = 0;

  /** @param {ProfileData} [data] @returns {Credentials | null} */
  function readCredentials(data) {
    try {
      const { serverEndpoint, serverCredentials } = data ?? profile.read();
      if (!serverEndpoint) return null;
      const credentials = secrets.readCredentials(serverCredentials);
      return validCredentials(credentials, serverEndpoint) ? credentials : null;
    } catch {
      // A profile copied from another OS account cannot decrypt its saved connection.
      return null;
    }
  }

  // Build one non-secret view per connection check, never a long-lived token cache.
  /** @returns {Profile} */
  function readConnectionSnapshot() {
    const data = profile.read();
    const endpoint = data.serverEndpoint ?? null;
    const saved = readCredentials(data);
    const transport = data.serverTransport ?? saved;
    const target = endpoint && connectionTarget(endpoint, transport);
    return { endpoint, target, remembered: Boolean(saved && isValidTls(saved.ip, saved.tls)), revision: endpointRevision };
  }

  /** @param {Endpoint | null} endpoint @param {Transport} [transport] */
  function saveServerEndpoint(endpoint, transport) {
    if (transport && !validTransport(transport)) throw new TypeError(connectionMessages.invalidTransport);
    const data = profile.read();
    // Only decrypt for a transport comparison on the same HTTP endpoint.
    const saved = data.serverEndpoint;
    const compare = transport && saved && matchesEndpoint({ ip: saved.ip, healthPort: saved.port }, endpoint);
    const previous = data.serverTransport ?? (compare ? readCredentials(data) : null);
    const { next, changed } = endpointUpdate(data, endpoint, previous, transport);
    profile.write(next);
    if (changed) endpointRevision++;
  }

  return {
    readConnectionSnapshot, readServerTarget: () => readConnectionSnapshot().target, saveServerEndpoint,
    serverEndpointRevision: () => endpointRevision,
    readServerEndpoint: () => profile.read().serverEndpoint ?? null,
    readServerTransport: () => profile.read().serverTransport ?? null,
    readServerCredentials: () => readCredentials(),
    readEnrollmentProof() {
      try {
        return secrets.readProof(profile.read().enrollmentProof);
      } catch { return null; }
    },
    /** @param {string} proof */
    saveEnrollmentProof(proof) {
      const enrollmentProof = secrets.sealProof(proof);
      if (enrollmentProof) profile.write({ ...profile.read(), enrollmentProof });
    },
    /** @param {Credentials} credentials */
    saveServerCredentials(credentials) {
      const data = profile.read();
      if (!validCredentials(credentials, data.serverEndpoint)) throw new Error(connectionMessages.credentialsMismatch);
      data.serverCredentials = secrets.sealCredentials(credentials);
      delete data.enrollmentProof;
      delete data.serverTransport;
      profile.write(data);
    },
    clearServerCredentials() {
      const data = profile.read();
      if (!Object.hasOwn(data, 'serverCredentials')) return;
      const previous = readCredentials(data);
      if (previous) data.serverTransport = { port: previous.port, tls: previous.tls };
      delete data.serverCredentials;
      profile.write(data);
    },
  };
}
