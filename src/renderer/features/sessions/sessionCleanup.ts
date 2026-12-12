import type { CleanupPreview, CleanupProgress, SessionsApi } from '../../api/types.ts';
import { cleanupStatuses, isCleanupStatus } from '../../../shared/contracts/transport.js';
import { cleanupErrors, cleanupMessages } from '../../resources/sessionCleanup.js';
import { lookup } from '../../resources/lookup.ts';

export function validatePreview(result: CleanupPreview, accountName: string) {
  if (result?.accountName !== accountName || !result.previewId) throw new Error(cleanupErrors.preview);
  return result;
}

export function validateProgress(result: CleanupProgress, accountName: string, jobId?: string) {
  if (result?.accountName !== accountName || !result.jobId || !isCleanupStatus(result.status) || result.status === cleanupStatuses.idle ||
      (jobId && result.jobId !== jobId)) throw new Error(cleanupErrors.status);
  return { ...result, status: result.status };
}

export function cleanupReason(result: CleanupProgress) {
  return lookup(cleanupMessages, result.reasonCode) ?? result.reason;
}

export async function startOrRecoverCleanup(api: Pick<SessionsApi, 'cleanSession' | 'getSessionCleanup'>,
  request: Parameters<SessionsApi['cleanSession']>[0], isActive: () => boolean) {
  const { accountName, previewId } = request;
  try {
    const result = await api.cleanSession(request);
    return validateProgress(result, accountName, previewId);
  } catch (cause) {
    if (!isActive()) return;
    // A lost reply may conceal an already running job. Never send a second start.
    try {
      const result = await api.getSessionCleanup({ accountName, jobId: previewId });
      return validateProgress(result, accountName, previewId);
    } catch {
      throw cause;
    }
  }
}
