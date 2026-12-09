import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, isValidSetting } from '../../shared/config/preferences.js';
import { isValidPort } from '../../shared/config/network.js';
import { ENROLLMENT_PROOF_PATTERN } from '../config/transport.js';
import { matchesEndpoint, validServerToken } from '../server/endpoint.js';

function publicSettings(data) {
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(settings)) {
    if (isValidSetting(key, data[key])) settings[key] = data[key];
  }
  return settings;
}

function validCredentials(credentials) {
  return !!credentials && typeof credentials.ip === 'string' && isIP(credentials.ip) !== 0 &&
    isValidPort(credentials.healthPort) && isValidPort(credentials.port) && typeof credentials.tls === 'boolean' &&
    validServerToken(credentials.token);
}

export function createSettingsStore(directory, safeStorage) {
  const file = join(directory, 'settings.json');

  function encryptionAvailable() {
    return safeStorage?.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
  }

  function readDocument() {
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch (error) {
      if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
      throw error;
    }
  }

  function writeDocument(data) {
    // Supply defaults for missing fields, preserving values written by newer versions.
    const next = { ...publicSettings(data), ...data };
    mkdirSync(directory, { recursive: true });
    const temporary = join(directory, `settings-${randomUUID()}.tmp`);
    try {
      writeFileSync(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      renameSync(temporary, file);
    } finally {
      rmSync(temporary, { force: true });
    }
    return next;
  }

  return {
    read: () => publicSettings(readDocument()),
    set(key, value) {
      if (!isValidSetting(key, value)) throw new TypeError('Недопустимая настройка или значение.');
      return publicSettings(writeDocument({ ...readDocument(), [key]: value }));
    },
    readServerEndpoint: () => readDocument().serverEndpoint ?? null,
    readServerTransport: () => readDocument().serverTransport ?? null,
    saveServerEndpoint(endpoint, transport) {
      const data = readDocument();
      const changed = !endpoint || data.serverEndpoint?.ip !== endpoint.ip || data.serverEndpoint?.port !== endpoint.port;
      if (changed) delete data.serverTransport;
      if (transport && (!isValidPort(transport.port) || typeof transport.tls !== 'boolean')) {
        throw new TypeError('Проверьте параметры соединения.');
      }
      const previous = data.serverTransport ?? (!changed ? this.readServerCredentials() : null);
      if (changed || (transport && (previous?.port !== transport.port || previous?.tls !== transport.tls))) {
        delete data.serverCredentials;
        delete data.enrollmentProof;
      }
      if (transport && endpoint && !data.serverCredentials) data.serverTransport = { port: transport.port, tls: transport.tls };
      data.serverEndpoint = endpoint;
      writeDocument(data);
    },
    readEnrollmentProof() {
      try {
        const encrypted = readDocument().enrollmentProof;
        if (!encrypted || !encryptionAvailable()) return null;
        const proof = safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
        return ENROLLMENT_PROOF_PATTERN.test(proof) ? proof : null;
      } catch { return null; }
    },
    saveEnrollmentProof(proof) {
      if (!ENROLLMENT_PROOF_PATTERN.test(proof) || !encryptionAvailable()) return;
      writeDocument({ ...readDocument(), enrollmentProof: safeStorage.encryptString(proof).toString('base64') });
    },
    readServerCredentials() {
      try {
        const { serverEndpoint, serverCredentials } = readDocument();
        if (!serverEndpoint || typeof serverCredentials !== 'string' || !encryptionAvailable()) return null;
        const encrypted = Buffer.from(serverCredentials, 'base64');
        const credentials = JSON.parse(safeStorage.decryptString(encrypted));
        return validCredentials(credentials) && matchesEndpoint(credentials, serverEndpoint) ? credentials : null;
      } catch {
        // A profile copied from another OS account cannot decrypt its saved connection.
        return null;
      }
    },
    saveServerCredentials(credentials) {
      const data = readDocument();
      if (!validCredentials(credentials) || !matchesEndpoint(credentials, data.serverEndpoint)) {
        throw new Error('Параметры подключения не соответствуют выбранному серверу.');
      }
      if (!encryptionAvailable()) throw new Error('Защищённое хранилище токенов недоступно.');
      const { ip, healthPort, port, tls, token } = credentials;
      delete data.enrollmentProof;
      delete data.serverTransport;
      data.serverCredentials = safeStorage.encryptString(JSON.stringify({ ip, healthPort, port, tls, token })).toString('base64');
      writeDocument(data);
    },
    clearServerCredentials() {
      const data = readDocument();
      if (Object.hasOwn(data, 'serverCredentials')) {
        const previous = this.readServerCredentials();
        if (previous) data.serverTransport = { port: previous.port, tls: previous.tls };
        delete data.serverCredentials;
        writeDocument(data);
      }
    },
  };
}
