import { cleanupErrors, cleanupTitles } from '../resources/sessionCleanup.js';

export function validatePreview(result, accountName) {
  if (result?.accountName !== accountName || !result.previewId) throw new Error(cleanupErrors.preview);
  return result;
}

export function validateProgress(result, accountName, jobId) {
  if (result?.accountName !== accountName || !result.jobId || !Object.hasOwn(cleanupTitles, result.status) ||
      (jobId && result.jobId !== jobId)) throw new Error(cleanupErrors.status);
  return result;
}

export async function startOrRecoverCleanup(api, request, isActive) {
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
