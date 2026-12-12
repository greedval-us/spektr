import { isIP } from 'node:net';
import { isLoopbackAddress } from '../../shared/config/network.js';

/** @param {string} ip */
export function isLoopback(ip) {
  return isIP(ip) !== 0 && isLoopbackAddress(ip);
}

/** @param {Partial<import('./ports.ts').ServerTarget> | null | undefined} record @param {import('../../shared/connection.ts').Endpoint | null | undefined} endpoint */
export function matchesEndpoint(record, endpoint) {
  return Boolean(endpoint && record && record.ip === endpoint.ip && record.healthPort === endpoint.port);
}

/** @param {unknown} token @returns {token is string} */
export function validServerToken(token) {
  return typeof token === 'string' && /^[!-~]{1,256}$/.test(token);
}
