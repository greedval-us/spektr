import type { CleanupPreview, CleanupProgress, SessionsApi } from '../../api/types.ts';
import { cleanupErrors, cleanupMessages, cleanupTitles } from '../../resources/sessionCleanup.js';

export function validatePreview(result: CleanupPreview, accountName: string) {
  if (result?.accountName !== accountName || !result.previewId) throw new Error(cleanupErrors.preview);
  return result;
}

export function validateProgress(result: CleanupProgress, accountName: string, jobId?: string) {
  if (result?.accountName !== accountName || !result.jobId || !Object.hasOwn(cleanupTitles, result.status) ||
      (jobId && result.jobId !== jobId)) throw new Error(cleanupErrors.status);
  return { ...result, status: result.status as keyof typeof cleanupTitles };
}

export function cleanupReason(result: CleanupProgress) {
  const code = result.reasonCode;
  return Object.hasOwn(cleanupMessages, code) ? cleanupMessages[code as keyof typeof cleanupMessages] : result.reason;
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
