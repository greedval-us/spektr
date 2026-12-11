import { queueText as text, targetFailureLabel, targetStatusLabel } from '../resources/targets.js';

export function targetPresentation(target) {
  const { status, nextAttemptAt, nextCheckAt, attemptCount } = target;
  const awaitingApproval = status === 'awaiting_approval';
  const retryScheduled = nextAttemptAt && ['pending', 'assigned', 'joining'].includes(status);
  const retryRemoval = status === 'remove_failed';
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
    needsInvite: status === 'needs_invite',
    canRetry: status === 'failed',
    canRemove: status !== 'removing',
    retryRemoval,
    removeLabel: retryRemoval ? text.retryLeave : text.remove,
  };
}
