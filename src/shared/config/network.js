import { isLoopbackAddress, networkDefaults } from '../contracts/transport.js';

export const DEFAULT_SERVER_IP = networkDefaults.host;
export const DEFAULT_HEALTH_PORT = networkDefaults.httpPort;
export const DEFAULT_GRPC_PORT = networkDefaults.grpcPort;
export const MIN_PORT = 1;
export const MAX_PORT = 65535;

/** @param {unknown} port @returns {port is number} */
export function isValidPort(port) {
  return typeof port === 'number' && Number.isInteger(port) && port >= MIN_PORT && port <= MAX_PORT;
}

export { isLoopbackAddress };

/** @param {string} ip */
export function requiresTls(ip) {
  return !isLoopbackAddress(ip);
}

/** @param {string} ip @param {unknown} tls */
export function isValidTls(ip, tls) {
  return typeof tls === 'boolean' && (tls || !requiresTls(ip));
}
