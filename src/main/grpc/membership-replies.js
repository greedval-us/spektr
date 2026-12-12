// @ts-check
/** @import { Membership, MembershipDetails, MembershipPage } from '../../shared/desktop.ts' */
/** @import { WireOutput } from './wire.ts' */
import { membershipKinds } from '../../shared/config/capture.js';
import { TelegramError } from './errors.js';

/**
 * @param {WireOutput<'getSessionMembership'>['membership']} row
 * @returns {row is Membership}
 */
function validMembership(row) {
  return row !== null && Object.hasOwn(membershipKinds, row.kind);
}

/** @param {WireOutput<'getChatCapture'>} reply @returns {{memberships: Membership[]}} */
export function captureMemberships({ memberships }) {
  if (!memberships.every(validMembership)) throw TelegramError.invalidResponse();
  return { memberships };
}

/** @param {WireOutput<'listSessionMemberships'>} page @returns {MembershipPage} */
export function membershipPage(page) {
  const { syncState } = page;
  // Older replies can omit the sync status, which protobuf decodes as ''.
  if (syncState !== '' && syncState !== 'ready' && syncState !== 'syncing' &&
      syncState !== 'error' && syncState !== 'offline') throw TelegramError.invalidResponse();
  return { ...page, ...captureMemberships(page), syncState };
}

/** @param {WireOutput<'getSessionMembership'>} reply @returns {MembershipDetails} */
export function membershipDetails(reply) {
  const { membership, role, source, ...details } = reply;
  if (!validMembership(membership) || (source !== 'cached' && source !== 'live') ||
      (role !== undefined && role !== 'owner' && role !== 'admin' && role !== 'member')) {
    throw TelegramError.invalidResponse();
  }
  return { ...details, membership, source, ...(role !== undefined && { role }) };
}
