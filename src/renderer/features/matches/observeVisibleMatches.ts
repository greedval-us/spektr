import type { Observation } from '../../api/types.ts';

export function observeVisibleMatches(
  body: HTMLTableSectionElement | null,
  items: readonly Pick<Observation, 'id' | 'viewed'>[],
  markVisible: (ids: string[]) => void,
) {
  const unread = new Set(items.filter(item => item.viewed === false).map(item => item.id));
  if (!body || !unread.size) return () => {};
  let observer: IntersectionObserver | undefined;

  function stopObserving() {
    observer?.disconnect();
    observer = undefined;
  }

  function canView() {
    return document.visibilityState === 'visible' && document.hasFocus();
  }

  function observe() {
    stopObserving();
    if (!body || !canView()) return;
    observer = new IntersectionObserver((entries, source) => {
      if (source !== observer || !canView()) return;
      const ids = entries
        .filter(entry => entry.isIntersecting && entry.intersectionRect.height > 0 && entry.intersectionRect.width > 0)
        .map(entry => (entry.target as HTMLElement).dataset.matchId)
        .filter((id): id is string => !!id);
      if (ids.length) markVisible(ids);
    }, { threshold: [0, 0.000001] });
    // The default root clips against both the scrolling pane and the window,
    // including rows whose expanded content is taller than the viewport.
    for (const row of body.querySelectorAll<HTMLTableRowElement>('tr[data-match-id]')) {
      if (row.dataset.matchId && unread.has(row.dataset.matchId)) observer.observe(row);
    }
  }

  window.addEventListener('focus', observe);
  window.addEventListener('blur', stopObserving);
  document.addEventListener('visibilitychange', observe);
  observe();
  return () => {
    stopObserving();
    window.removeEventListener('focus', observe);
    window.removeEventListener('blur', stopObserving);
    document.removeEventListener('visibilitychange', observe);
  };
}
