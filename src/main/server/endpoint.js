import { isIP } from 'node:net';
import { isLoopbackAddress } from '../../shared/config/network.js';

export function isLoopback(ip) {
  return isIP(ip) !== 0 && isLoopbackAddress(ip);
}

export function matchesEndpoint(record, endpoint) {
  return Boolean(endpoint && record && record.ip === endpoint.ip && record.healthPort === endpoint.port);
}

export function validServerToken(token) {
  return typeof token === 'string' && /^[!-~]{1,256}$/.test(token);
}
