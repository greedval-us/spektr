import { ENROLLMENT_PROOF_PATTERN } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';

// Keep the existing base64 format so a profile can be reopened after an upgrade.
export function createProfileSecrets(safeStorage) {
  function available() {
    return safeStorage?.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
  }

  function seal(value) {
    return safeStorage.encryptString(value).toString('base64');
  }

  function unseal(value) {
    if (!value || typeof value !== 'string' || !available()) return null;
    return safeStorage.decryptString(Buffer.from(value, 'base64'));
  }

  return {
    readCredentials(encrypted) {
      const value = unseal(encrypted);
      return value ? JSON.parse(value) : null;
    },
    sealCredentials({ ip, healthPort, port, tls, token }) {
      if (!available()) throw new Error(connectionMessages.keyringUnavailable);
      return seal(JSON.stringify({ ip, healthPort, port, tls, token }));
    },
    readProof(encrypted) {
      const proof = unseal(encrypted);
      return proof && ENROLLMENT_PROOF_PATTERN.test(proof) ? proof : null;
    },
    sealProof(proof) {
      return ENROLLMENT_PROOF_PATTERN.test(proof) && available() ? seal(proof) : null;
    },
  };
}
