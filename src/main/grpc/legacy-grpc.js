import grpc from '@grpc/grpc-js';

// grpc-js reports oversize legacy replies with the same status as rate limits.
// Only this transport-specific diagnostic allows a smaller page retry.
export function isLegacyOversize(error) {
  return error?.code === grpc.status.RESOURCE_EXHAUSTED &&
    typeof error.details === 'string' && error.details.startsWith('Received message larger than max');
}
