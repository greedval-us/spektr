import { isIP } from 'node:net';
import { DEFAULT_GRPC_PORT, isValidPort, requiresTls } from '../../shared/config/network.js';
import { ENROLLMENT_PROOF_PATTERN } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { matchesEndpoint, validServerToken } from '../server/endpoint.js';

function validTransport(transport) {
  return isValidPort(transport.port) && typeof transport.tls === 'boolean';
}

function validCredentials(credentials, endpoint) {
  return matchesEndpoint(credentials, endpoint) && typeof credentials.ip === 'string' && isIP(credentials.ip) !== 0 &&
    isValidPort(credentials.healthPort) && validTransport(credentials) && validServerToken(credentials.token);
}

export function createServerProfile(profile, safeStorage) {
  function encryptionAvailable() {
    return safeStorage?.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
  }

  function seal(value) {
    return safeStorage.encryptString(value).toString('base64');
  }

  function unseal(value) {
    return safeStorage.decryptString(Buffer.from(value, 'base64'));
  }

  function readCredentials(data) {
    try {
      const { serverEndpoint, serverCredentials } = data ?? profile.read();
      if (!serverEndpoint || typeof serverCredentials !== 'string' || !encryptionAvailable()) return null;
      const credentials = JSON.parse(unseal(serverCredentials));
      return validCredentials(credentials, serverEndpoint) ? credentials : null;
    } catch {
      // A profile copied from another OS account cannot decrypt its saved connection.
      return null;
    }
  }

  function readServerTarget() {
    const data = profile.read();
    const address = data.serverEndpoint;
    if (!address) return null;
    const transport = data.serverTransport ?? readCredentials(data);
    return { ip: address.ip, healthPort: address.port, port: transport?.port ?? DEFAULT_GRPC_PORT,
      tls: transport?.tls ?? requiresTls(address.ip) };
  }

  function saveServerEndpoint(endpoint, transport) {
    if (transport && !validTransport(transport)) throw new TypeError(connectionMessages.invalidTransport);
    const data = profile.read();
    const changed = !endpoint || data.serverEndpoint?.ip !== endpoint.ip || data.serverEndpoint?.port !== endpoint.port;
    if (changed) delete data.serverTransport;
    const previous = transport && !changed ? (data.serverTransport ?? readCredentials(data)) : null;
    if (changed || (transport && (previous?.port !== transport.port || previous?.tls !== transport.tls))) {
      delete data.serverCredentials;
      delete data.enrollmentProof;
    }
    if (transport && endpoint && !data.serverCredentials) data.serverTransport = { port: transport.port, tls: transport.tls };
    data.serverEndpoint = endpoint;
    profile.write(data);
  }

  return {
    readServerTarget, saveServerEndpoint,
    readServerEndpoint: () => profile.read().serverEndpoint ?? null,
    readServerTransport: () => profile.read().serverTransport ?? null,
    readServerCredentials: () => readCredentials(),
    readEnrollmentProof() {
      try {
        const encrypted = profile.read().enrollmentProof;
        if (!encrypted || !encryptionAvailable()) return null;
        const proof = unseal(encrypted);
        return ENROLLMENT_PROOF_PATTERN.test(proof) ? proof : null;
      } catch { return null; }
    },
    saveEnrollmentProof(proof) {
      if (!ENROLLMENT_PROOF_PATTERN.test(proof) || !encryptionAvailable()) return;
      profile.write({ ...profile.read(), enrollmentProof: seal(proof) });
    },
    saveServerCredentials(credentials) {
      const data = profile.read();
      if (!validCredentials(credentials, data.serverEndpoint)) throw new Error(connectionMessages.credentialsMismatch);
      if (!encryptionAvailable()) throw new Error(connectionMessages.keyringUnavailable);
      const { ip, healthPort, port, tls, token } = credentials;
      data.serverCredentials = seal(JSON.stringify({ ip, healthPort, port, tls, token }));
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
