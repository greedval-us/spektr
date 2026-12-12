import { targetStatus as s, canAttemptJoin, canRequestRemoval, canRetryJoin } from '../../../shared/contracts/targets.js';
import { queueText as text, targetFailureLabel, targetStatusLabel } from '../../resources/targets.js';

/** @param {import('../../api/types.ts').Target} target */
export function targetPresentation(target) {
  const { status, nextAttemptAt, nextCheckAt, attemptCount = 0 } = target;
  const awaitingApproval = status === s.awaitingApproval;
  const retryScheduled = nextAttemptAt && canAttemptJoin(status);
  const retryRemoval = status === s.removeFailed;
  return {
    name: target.reference || target.chatId,
    status: retryScheduled ? text.retryScheduled : targetStatusLabel(status),
    reason: targetFailureLabel(target.failureReason, status),
    reasonLabel: awaitingApproval ? text.checkIssue : text.reason,
    countLabel: awaitingApproval ? text.checkCount : text.attemptCount,
    failureCount: awaitingApproval ? text.checkFailures(attemptCount) : text.attempts(attemptCount),
    scheduledAt: awaitingApproval ? nextCheckAt || nextAttemptAt : nextAttemptAt,
    scheduleLabel: awaitingApproval ? text.nextCheck : text.nextAttempt,
    awaitingApproval,
    needsInvite: status === s.needsInvite,
    canRetry: canRetryJoin(status),
    canRemove: canRequestRemoval(status),
    retryRemoval,
    removeLabel: retryRemoval ? text.retryLeave : text.remove,
  };
}
