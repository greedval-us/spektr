import type { SessionErrorEntry, SessionsApi } from '../../api/types.ts';
import { sessionJournalCachedPages, sessionJournalWindowPages } from '../../config/workspace.js';

type Page = Awaited<ReturnType<SessionsApi['listSessionErrors']>>;
type Cached<Row> = { beforeId: string; page: Page; rows: Row[] };

// Only cursors survive eviction. Cached DTOs and formatted rows form a bounded,
// contiguous window with a smaller visible range inside it.
export class JournalWindow<Row> {
  readonly #format: (entry: SessionErrorEntry) => Row;
  readonly #pages: Cached<Row>[] = [];
  readonly #evicted: string[] = [];
  #first = 0;

  constructor(format: (entry: SessionErrorEntry) => Row) {
    this.#format = format;
  }

  get visible() { return this.#pages.slice(this.#first, this.#first + sessionJournalWindowPages); }
  get hasNewer() { return this.#first > 0 || this.#evicted.length > 0; }
  get newerCursor() { return this.#evicted.at(-1); }

  clear() {
    this.#pages.length = this.#evicted.length = this.#first = 0;
  }

  move(direction: 'newer' | 'older') {
    const newer = direction === 'newer';
    const target = this.#pages[newer ? this.#first - 1 : this.#first + sessionJournalWindowPages];
    if (!target) return;
    this.#first += newer ? -1 : 1;
    return target.page;
  }

  append(beforeId: string, page: Page) {
    const previous = this.#pages.at(-1);
    if (previous && !page.entries.length) {
      previous.page = { ...previous.page, nextBeforeId: '' };
      return;
    }
    this.#pages.push({ beforeId, page, rows: page.entries.map(this.#format) });
    if (this.#pages.length > sessionJournalCachedPages) {
      const evicted = this.#pages.shift();
      if (evicted) this.#evicted.push(evicted.beforeId);
    }
    this.#first = Math.max(0, this.#pages.length - sessionJournalWindowPages);
  }

  prepend(beforeId: string, page: Page) {
    this.#evicted.pop();
    // New entries can shift the first page. Discard a suffix that no longer joins it.
    if (page.nextBeforeId !== this.#pages[0]?.beforeId) this.#pages.length = 0;
    this.#pages.unshift({ beforeId, page, rows: page.entries.map(this.#format) });
    if (this.#pages.length > sessionJournalCachedPages) this.#pages.pop();
    this.#first = 0;
  }
}
