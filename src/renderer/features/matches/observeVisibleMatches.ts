import type { Observation } from '../../api/types.ts';

const dwellMs = 600;
const requiredHeight = (height: number) => Math.min(40, height / 4);

function visibleInPane(row: HTMLElement, pane?: DOMRect) {
  const rect = row.getBoundingClientRect();
  const top = Math.max(0, pane?.top ?? 0, rect.top);
  const bottom = Math.min(window.innerHeight, pane?.bottom ?? Infinity, rect.bottom);
  const left = Math.max(0, pane?.left ?? 0, rect.left);
  const right = Math.min(window.innerWidth, pane?.right ?? Infinity, rect.right);
  return right > left && bottom > top && bottom - top >= requiredHeight(rect.height);
}

export function observeVisibleMatches(
  body: HTMLTableSectionElement | null,
  items: readonly Pick<Observation, 'id' | 'viewed'>[],
  markVisible: (ids: string[]) => void,
) {
  const unread = new Set(items.filter(item => item.viewed === false).map(item => item.id));
  if (!body || !unread.size) return () => {};
  const pane = body.closest('.match-results, .page-content');
  const intersecting = new Map<string, HTMLElement>();
  const waiting = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let observer: IntersectionObserver | undefined;

  function stopObserving() {
    observer?.disconnect();
    observer = undefined;
    clearTimeout(timer);
    timer = undefined;
    waiting.clear();
    intersecting.clear();
  }

  function canView() {
    return document.visibilityState === 'visible' && document.hasFocus();
  }

  function update(id: string, visible: boolean) {
    if (!visible) waiting.delete(id);
    else if (!waiting.has(id)) waiting.set(id, Date.now() + dwellMs);
  }

  // The 40px boundary can move within a single IntersectionObserver threshold.
  function measure() {
    if (!intersecting.size || !canView()) return;
    const bounds = pane?.getBoundingClientRect();
    for (const [id, row] of intersecting) update(id, visibleInPane(row, bounds));
    schedule();
  }

  function schedule() {
    if (timer !== undefined || !waiting.size) return;
    const earliest = Math.min(...waiting.values());
    timer = setTimeout(() => {
      timer = undefined;
      if (!canView()) return stopObserving();
      const now = Date.now();
      const bounds = pane?.getBoundingClientRect();
      const ids = [];
      for (const [id, due] of waiting) {
        if (due > now) continue;
        waiting.delete(id);
        const row = intersecting.get(id);
        if (!row || !visibleInPane(row, bounds)) continue;
        intersecting.delete(id);
        observer?.unobserve(row);
        ids.push(id);
      }
      if (ids.length) markVisible(ids);
      schedule();
    }, Math.max(0, earliest - Date.now()));
  }

  function observe() {
    stopObserving();
    if (!body || !canView()) return;
    observer = new IntersectionObserver((entries, source) => {
      if (source !== observer || !canView()) return;
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.matchId;
        if (!id || !unread.has(id)) continue;
        const { width, height } = entry.intersectionRect;
        if (entry.isIntersecting) intersecting.set(id, entry.target as HTMLElement);
        else intersecting.delete(id);
        update(id, entry.isIntersecting && width > 0 && height > 0 && height >= requiredHeight(entry.boundingClientRect.height));
      }
      schedule();
    }, { threshold: [0, 0.25, 1] });
    // The default root clips against both the scrolling pane and the window,
    // including rows whose expanded content is taller than the viewport.
    for (const row of body.querySelectorAll<HTMLTableRowElement>('tr[data-match-id]')) {
      if (row.dataset.matchId && unread.has(row.dataset.matchId)) observer.observe(row);
    }
  }

  const layout = new ResizeObserver(measure);
  layout.observe(body);
  window.addEventListener('focus', observe);
  pane?.addEventListener('scroll', measure, { passive: true });
  window.addEventListener('resize', measure);
  window.addEventListener('blur', stopObserving);
  document.addEventListener('visibilitychange', observe);
  observe();
  return () => {
    stopObserving();
    layout.disconnect();
    window.removeEventListener('focus', observe);
    pane?.removeEventListener('scroll', measure);
    window.removeEventListener('resize', measure);
    window.removeEventListener('blur', stopObserving);
    document.removeEventListener('visibilitychange', observe);
  };
}
