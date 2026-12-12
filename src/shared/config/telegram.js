import { sessionLimits, maxReferenceCodeUnits, maxTargetBatchEntries, telegramPages, maxMatchViewIds } from '../contracts/limits.js';
export { matchKinds } from '../contracts/limits.js';
export { ACCOUNT_NAME_PATTERN, PHONE_NUMBER_PATTERN } from '../contracts/telegram.js';
export { isPositiveId, isNegativeId, MAX_SIGNED_ID as MAX_TARGET_ID } from '../contracts/validation.js';

export const TELEGRAM_LIMIT = Object.freeze({
  accountNameBytes: sessionLimits.maxAccountNameLength,
  phoneNumberBytes: sessionLimits.maxPhoneNumberBytes,
  loginAnswerBytes: sessionLimits.maxChallengeAnswerBytes,
  cursorBytes: 64,
  cleanupIdBytes: 128,
  targetReferenceCodeUnits: maxReferenceCodeUnits,
  maxTargetBatchEntries,
  maxLoginRetrySeconds: sessionLimits.maxFloodWaitSeconds,
  maxPageSize: telegramPages.maxSize,
  maxMatchViewIds,
});
