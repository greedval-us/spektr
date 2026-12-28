export const workspacePolling = Object.freeze({
  searchDelayMs: 250,
  intervalMs: 3_000,
  participationIntervalMs: 30_000,
  unreadIntervalMs: 10_000,
  maxDelayMs: 30_000,
  cleanupIntervalMs: 1_500,
  cleanupRetryMs: 5_000,
});

export const groupPages = Object.freeze({
  regular: 6,
  compact: 3,
  compactViewport: '(max-width: 640px), (max-height: 620px)',
});

export const matchFeed = Object.freeze({
  pageSize: 25,
  sizes: Object.freeze([25, 50, 100]),
  searchDelayMs: workspacePolling.searchDelayMs,
});

export const matchPreview = Object.freeze({
  reasonPageSize: 5,
  maxSyncHighlightWork: 1024 ** 2, // UTF-16 code units × number of reasons
  maxCharacters: 200,
  maxLines: 4,
  contextCharacters: 48,
});

export const monitoringPageSize = 8;
export const unavailablePageSize = 50;
export const sessionListPageSize = 8;
export const sessionJournalPageSize = 25;
export const sessionJournalWindowPages = 4;
export const sessionJournalCachedPages = sessionJournalWindowPages * 2;
export const rulePreviewPageSize = 25;
export const targetFailurePageSize = 25;
