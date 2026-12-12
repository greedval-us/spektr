import grpc from '@grpc/grpc-js';

// grpc-js reports oversize legacy replies with the same status as rate limits.
// Only this transport-specific diagnostic allows a smaller page retry.
// grpc-js StreamDecoder has no distinct status for this case. Fail closed on
// a different diagnostic, especially Telegram account or request rate limits.
const receiveLimit = /^Received message larger than max \((\d+) vs (\d+)\)$/;

/** @param {unknown} error */
export function isLegacyOversize(error) {
  if (!error || typeof error !== 'object' || !('code' in error) || error.code !== grpc.status.RESOURCE_EXHAUSTED ||
    !('details' in error) || typeof error.details !== 'string') return false;
  const sizes = receiveLimit.exec(error.details);
  return !!sizes && Number(sizes[1]) > Number(sizes[2]);
}
