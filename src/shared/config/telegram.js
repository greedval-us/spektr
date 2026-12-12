export const matchKinds = Object.freeze({ message: 'message', comment: 'comment' });

export const TELEGRAM_LIMIT = Object.freeze({
  accountNameBytes: 64,
  phoneNumberBytes: 64,
  loginAnswerBytes: 4096,
  cursorBytes: 64,
  cleanupIdBytes: 128,
  targetReferenceCodeUnits: 256,
  maxTargetBatchEntries: 100,
  maxLoginRetrySeconds: 2 ** 31 - 1,
  maxPageSize: 100,
  maxMatchViewIds: 100,
});

// Windows device names cannot be used as session file names on the server.
export const ACCOUNT_NAME_PATTERN = `(?!(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$)[a-z0-9][a-z0-9_\\-]{0,${TELEGRAM_LIMIT.accountNameBytes - 1}}`;
export const PHONE_NUMBER_PATTERN = '\\+[1-9][0-9]{4,14}';
export const CHAT_ID_PATTERN = /^-[1-9]\d{0,18}$/;
export const MIN_CHAT_ID = -(2n ** 63n);
export const TARGET_ID_PATTERN = /^[1-9]\d{0,18}$/;
export const MAX_TARGET_ID = 2n ** 63n - 1n;

export function isPositiveId(id) {
  return typeof id === 'string' && TARGET_ID_PATTERN.test(id) && BigInt(id) <= MAX_TARGET_ID;
}
