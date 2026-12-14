import { createHash } from 'node:crypto';

/** @typedef {ReturnType<typeof import('./profileDocument.js').createProfileDocument>} Profile */
/** @param {Profile} profile @param {import('./serverProfile.js').Credentials} credentials */
export function alertCheckpoint(profile, { ip, port, tls, token }) {
  const key = createHash('sha256').update(JSON.stringify([ip, port, tls, token])).digest('hex');
  const data = profile.read();
  const last = data.alertCursor;
  return {
    cursor: data.alertScope === key && typeof last === 'string' && /^(0|[1-9]\d{0,18})$/.test(last) ? last : '',
    /** @param {string} cursor */
    save(cursor) {
      profile.write({ ...profile.read(), alertScope: key, alertCursor: cursor });
    },
  };
}
