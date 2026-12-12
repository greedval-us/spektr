import { ENROLLMENT_PROOF_PATTERN } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';

// Keep the existing base64 format so a profile can be reopened after an upgrade.
/** @param {Pick<Electron.SafeStorage, 'isEncryptionAvailable' | 'getSelectedStorageBackend' | 'encryptString' | 'decryptString'>} [safeStorage] */
export function createProfileSecrets(safeStorage) {
  function available() {
    return safeStorage?.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
  }

  /** @param {string} value */
  function seal(value) {
    if (!safeStorage) throw new Error(connectionMessages.keyringUnavailable);
    return safeStorage.encryptString(value).toString('base64');
  }

  /** @param {unknown} value */
  function unseal(value) {
    if (!safeStorage || !value || typeof value !== 'string' || !available()) return null;
    return safeStorage.decryptString(Buffer.from(value, 'base64'));
  }

  return {
    /** @param {unknown} encrypted @returns {Partial<import('./serverProfile.js').Credentials> | null} */
    readCredentials(encrypted) {
      const value = unseal(encrypted);
      /** @type {unknown} */
      const data = value ? JSON.parse(value) : null;
      return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
    },
    /** @param {import('./serverProfile.js').Credentials} credentials */
    sealCredentials({ ip, healthPort, port, tls, token }) {
      if (!available()) throw new Error(connectionMessages.keyringUnavailable);
      return seal(JSON.stringify({ ip, healthPort, port, tls, token }));
    },
    /** @param {unknown} encrypted */
    readProof(encrypted) {
      const proof = unseal(encrypted);
      return proof && ENROLLMENT_PROOF_PATTERN.test(proof) ? proof : null;
    },
    /** @param {string} proof */
    sealProof(proof) {
      return ENROLLMENT_PROOF_PATTERN.test(proof) && available() ? seal(proof) : null;
    },
  };
}
