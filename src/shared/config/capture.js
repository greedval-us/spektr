export { captureLimits } from '../contracts/limits.js';
export const captureModes = Object.freeze({ active: 'active', paused: 'paused', keep: 'keep' });
export const membershipKinds = Object.freeze({ group: 'group', channel: 'channel' });
export const captureFilters = Object.freeze({ default: 'default', paused: captureModes.paused, scenario: 'scenario' });
export const unavailableFilters = /** @type {const} */ ([
  'all', 'membership_missing', 'access_lost', 'awaiting_approval', 'replacement',
  'restricted', 'invalid_peer', 'archived', 'recovered',
]);
