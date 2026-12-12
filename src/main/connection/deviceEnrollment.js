// @ts-check
/** @import { ConnectionOptions, ServerTarget, Enrollment } from './ports.ts' */
import { randomBytes } from 'node:crypto';
import { APPROVAL_CODE_PATTERN, ENROLLMENT_PROOF_BYTES, RECONNECT } from '../config/transport.js';
import { requestDeviceAccess } from './deviceAccess.js';
import { approveLocalDevice } from './localDeviceApproval.js';

/** @param {Pick<ConnectionOptions, 'store' | 'enroll' | 'approve'>} options @returns {Enrollment} */
export function createDeviceEnrollment({ store, enroll = requestDeviceAccess, approve = approveLocalDevice }) {
  /** @type {string | undefined} */
  let proof;
  let approvalCode = '';
  let retryAt = 0;

  function clear() {
    proof = undefined;
    approvalCode = '';
    retryAt = 0;
  }

  /** @param {ServerTarget} target @param {AbortSignal} signal */
  async function request(target, signal) {
    if (!proof) {
      proof = store.readEnrollmentProof() ?? randomBytes(ENROLLMENT_PROOF_BYTES).toString('hex');
      try { store.saveEnrollmentProof(proof); } catch { /* A locked profile can keep the request in memory. */ }
    }
    const reply = await enroll(target, proof, signal);
    signal.throwIfAborted();
    if (reply.token) return reply.token;
    if (!reply.approvalCode || !APPROVAL_CODE_PATTERN.test(reply.approvalCode)) throw new Error('Invalid approval response');
    if (approvalCode !== reply.approvalCode) {
      approvalCode = reply.approvalCode;
      retryAt = 0;
    }
    if (Date.now() < retryAt) return;
    const approved = await approve(target, approvalCode, proof, signal);
    signal.throwIfAborted();
    retryAt = approved ? Infinity : Date.now() + RECONNECT.localApprovalRetryMs;
  }

  return { get approvalCode() { return approvalCode; }, request, clear };
}
