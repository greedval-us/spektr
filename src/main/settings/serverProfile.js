import { isIP } from 'node:net';
import { DEFAULT_GRPC_PORT, isValidPort, isValidTls, requiresTls } from '../../shared/config/network.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint, validServerToken } from '../connection/endpoint.js';
import { createProfileSecrets } from './profileSecrets.js';

function validTransport(transport) {
  return isValidPort(transport.port) && typeof transport.tls === 'boolean';
}

function validCredentials(credentials, endpoint) {
  return matchesEndpoint(credentials, endpoint) && typeof credentials.ip === 'string' && isIP(credentials.ip) !== 0 &&
    isValidPort(credentials.healthPort) && validTransport(credentials) && validServerToken(credentials.token);
}

export function createServerProfile(profile, safeStorage) {
  const secrets = createProfileSecrets(safeStorage);
  let endpointRevision = 0;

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
  function readConnectionSnapshot() {
    const data = profile.read();
    const endpoint = data.serverEndpoint ?? null;
    const saved = readCredentials(data);
    const transport = data.serverTransport ?? saved;
    const target = endpoint && { ip: endpoint.ip, healthPort: endpoint.port, port: transport?.port ?? DEFAULT_GRPC_PORT,
      tls: transport?.tls ?? requiresTls(endpoint.ip) };
    return { endpoint, target, remembered: Boolean(saved && isValidTls(saved.ip, saved.tls)), revision: endpointRevision };
  }

  function saveServerEndpoint(endpoint, transport) {
    if (transport && !validTransport(transport)) throw new TypeError(connectionMessages.invalidTransport);
    const data = profile.read();
    const changed = !endpoint || data.serverEndpoint?.ip !== endpoint.ip || data.serverEndpoint?.port !== endpoint.port;
    if (changed) delete data.serverTransport;
    const previous = transport && !changed ? (data.serverTransport ?? readCredentials(data)) : null;
    const changedTarget = changed || (transport && (previous?.port !== transport.port || previous?.tls !== transport.tls));
    if (changedTarget) {
      delete data.serverCredentials;
      delete data.enrollmentProof;
    }
    if (transport && endpoint && !data.serverCredentials) data.serverTransport = { port: transport.port, tls: transport.tls };
    data.serverEndpoint = endpoint;
    profile.write(data);
    if (changedTarget) endpointRevision++;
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
    saveEnrollmentProof(proof) {
      const enrollmentProof = secrets.sealProof(proof);
      if (enrollmentProof) profile.write({ ...profile.read(), enrollmentProof });
    },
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
