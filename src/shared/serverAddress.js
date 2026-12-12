// @ts-check
/** @import { Access, ServerAddress } from './connection.ts' */

/** @param {Pick<Access, 'ip' | 'healthPort' | 'port' | 'tls'>} target
 *  @returns {ServerAddress} */
export function serverAddress(target) {
  return { ip: target.ip, httpPort: target.healthPort, grpcPort: target.port, tls: target.tls };
}

/** @param {ServerAddress} left @param {ServerAddress} right */
export function sameServerAddress(left, right) {
  return left.ip === right.ip && left.httpPort === right.httpPort &&
    left.grpcPort === right.grpcPort && left.tls === right.tls;
}
