// @ts-check
import { connectionMessages } from '../resources/connection.js';

/** @import { ConnectionServices, Profile, Publish, ServerTarget } from './ports.ts' */

/** @param {Pick<ConnectionServices, 'telegram' | 'enrollment'>} services
 *  @param {{target: ServerTarget | null | undefined, unavailable: boolean, message: string}} state
 *  @param {Profile} [snapshot]
 *  @returns {import('../../shared/connection.ts').Access} */
export function describeConnection({ telegram, enrollment }, { target, unavailable, message }, snapshot) {
  // A failed profile read must not trigger another one while reporting it.
  if (unavailable) {
    return { configured: false, remembered: false, ip: target?.ip ?? '', healthPort: target?.healthPort ?? null,
      ...(target && { port: target.port, tls: target.tls }), approvalCode: '', restoreError: connectionMessages.endpointSaveFailed };
  }
  const current = telegram.state(snapshot);
  return { ...current, healthPort: target?.healthPort ?? null, ...(target && { port: target.port, tls: target.tls }),
    approvalCode: enrollment.approvalCode, restoreError: message || (current.configured ? current.restoreError : '') };
}

/** @param {(snapshot?: Profile) => ReturnType<typeof describeConnection>} describe
 *  @param {Publish} publish */
export function publishChanges(describe, publish) {
  /** @type {string | undefined} */
  let lastPublished;
  /** @param {Profile} [snapshot] */
  return snapshot => {
    try {
      const current = describe(snapshot);
      const digest = JSON.stringify(current);
      if (digest !== lastPublished) {
        publish(current);
        lastPublished = digest;
      }
      return true;
    } catch {
      lastPublished = undefined;
      return false;
    }
  };
}
