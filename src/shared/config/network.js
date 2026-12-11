export const DEFAULT_SERVER_IP = '127.0.0.1';
export const DEFAULT_HEALTH_PORT = 3000;
export const DEFAULT_GRPC_PORT = 50051;
export const MIN_PORT = 1;
export const MAX_PORT = 65535;

export function isValidPort(port) {
  return Number.isInteger(port) && port >= MIN_PORT && port <= MAX_PORT;
}

export function isLoopbackAddress(ip) {
  if (typeof ip !== 'string') return false;
  if (ip.startsWith('127.')) {
    const octets = ip.split('.');
    return octets.length === 4 && octets.every(part => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
  }
  if (!ip.includes(':') || !/^[\da-f:.]+$/i.test(ip)) return false;
  try {
    return new URL(`http://[${ip}]`).hostname === '[::1]';
  } catch {
    return false;
  }
}

export function requiresTls(ip) {
  return !isLoopbackAddress(ip);
}

export function isValidTls(ip, tls) {
  return typeof tls === 'boolean' && (tls || !requiresTls(ip));
}
