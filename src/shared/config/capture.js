export { captureLimits } from '../contracts/limits.js';
export const captureModes = Object.freeze({ active: 'active', paused: 'paused', keep: 'keep' });
export const membershipKinds = Object.freeze({ group: 'group', channel: 'channel' });
export const captureFilters = Object.freeze({ default: 'default', paused: captureModes.paused, scenario: 'scenario' });
