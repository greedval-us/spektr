import { shallowReactive, shallowRef } from 'vue';
import { DesktopError } from '../../../api/telegram.ts';
import type { MatchesApi } from '../../../api/types.ts';
import { TELEGRAM_LIMIT } from '../../../../shared/config/telegram.js';
import type { MatchFilters } from './matchPage.ts';

type ReadApi = Pick<MatchesApi, 'markMatchesViewed' | 'markMatchesUnread' | 'markFilteredMatchesViewed' | 'getMatchUnreadCount'>;
type Acknowledge = (ids: ReadonlySet<string>, viewed: boolean) => void;

// Owns pending manual actions for one connection. A late reply must never affect its replacement.
export class MatchViews {
  readonly unreadCount = shallowRef<string | null>(null);
  readonly error = shallowRef('');
  readonly markingAll = shallowRef(false);
  readonly #queued = shallowReactive(new Map<string, boolean>());
  readonly #pending = shallowRef<ReadonlySet<string>>();
  readonly #api: ReadApi;
  readonly #acknowledge: Acknowledge;
  #revision = 0;

  constructor(api: ReadApi, acknowledge: Acknowledge) {
    this.#api = api;
    this.#acknowledge = acknowledge;
  }

  get busy() {
    return this.markingAll.value || !!this.#pending.value;
  }

  isMarking(id: string) {
    return this.markingAll.value || this.#queued.has(id) || !!this.#pending.value?.has(id);
  }

  reset() {
    this.#queued.clear();
    this.#pending.value = undefined;
    this.markingAll.value = false;
    this.error.value = '';
    this.unreadCount.value = null;
    ++this.#revision;
  }

  async readUnreadCount() {
    if (this.busy) return;
    const revision = ++this.#revision;
    const result = await this.#api.getMatchUnreadCount();
    if (revision === this.#revision) this.unreadCount.value = result.count;
  }

  async markAll(filters: MatchFilters) {
    if (this.busy) return false;
    this.markingAll.value = true;
    this.error.value = '';
    const revision = ++this.#revision;
    try {
      await this.#api.markFilteredMatchesViewed({ ...filters, unreadOnly: true });
      return revision === this.#revision;
    } finally {
      if (revision === this.#revision) this.markingAll.value = false;
    }
  }

  // Quick clicks share a bounded write. Changing filters never cancels an explicit click.
  async setRead(id: string, viewed: boolean) {
    if (this.isMarking(id)) return false;
    this.#queued.set(id, viewed);
    if (this.#pending.value) return false;
    this.error.value = '';
    let changed = false;
    while (this.#queued.size) {
      const { ids, viewed: target } = this.#takeBatch();
      this.#pending.value = ids;
      const revision = ++this.#revision;
      try {
        const request = { ids: [...ids] };
        const result = target ? await this.#api.markMatchesViewed(request) : await this.#api.markMatchesUnread(request);
        if (revision !== this.#revision) return false;
        this.unreadCount.value = result.count;
        this.#acknowledge(ids, target);
        changed = true;
      } catch (error) {
        if (revision !== this.#revision) return false;
        this.error.value = error instanceof DesktopError && error.code === 'UNIMPLEMENTED'
          ? 'Для этой операции нужно обновить Spektr Server.'
          : 'Не удалось изменить отметку прочтения. Повторите попытку.';
      } finally {
        if (revision === this.#revision) this.#pending.value = undefined;
      }
    }
    return changed;
  }

  #takeBatch() {
    // A batch always sets a single explicit state, so retrying it is safe.
    const viewed = this.#queued.values().next().value!;
    const ids = new Set<string>();
    for (const [id, target] of this.#queued) {
      if (target !== viewed) continue;
      ids.add(id);
      this.#queued.delete(id);
      if (ids.size === TELEGRAM_LIMIT.maxMatchViewIds) break;
    }
    return { ids, viewed };
  }
}
