export const workspacePolling = Object.freeze({
  intervalMs: 3_000,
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
  searchDelayMs: 250,
});
