export const MAX_GRPC_REQUEST_BYTES = 8 * 1024;
export const MAX_GRPC_RESPONSE_BYTES = 4 * 1024 * 1024;
export const MAX_RESPONSE_STREAM_BYTES = 64 * 1024 * 1024;

export const REQUEST_TIMEOUT = Object.freeze({
  healthMs: 5000,
  enrollmentMs: 5000,
  dockerMs: 5000,
  probeMs: 5000,
  unaryMs: 30_000,
  cleanupPreviewMs: 120_000,
  loginIdleMs: 120_000,
  loginStreamMs: 300_000,
});

export const RECONNECT = Object.freeze({
  initialDelayMs: 1000,
  maxDelayMs: 30_000,
  approvalPollMs: 2000,
  probeIntervalMs: 8000,
  localApprovalRetryMs: 30_000,
});

export const HEALTH_RESPONSE_MAX_BYTES = 4096;
// These identify the local Compose deployment allowed to approve this device.
export const LOCAL_DOCKER = Object.freeze({
  host: 'npipe:////./pipe/docker_engine',
  project: 'spektr-server',
  service: 'server',
  approvalScript: 'src/cli/approve-client.js',
  maxOutputBytes: 65536,
});
export const APPROVAL_CODE_BYTES = 4;
export const APPROVAL_CODE_PATTERN = new RegExp(`^[A-F0-9]{${APPROVAL_CODE_BYTES * 2}}$`);
export const ENROLLMENT_PROOF_BYTES = 32;
export const ENROLLMENT_PROOF_PATTERN = new RegExp(`^[a-f0-9]{${ENROLLMENT_PROOF_BYTES * 2}}$`);
