import { computed, shallowRef } from 'vue';
import type { Collection, Rule, RulesApi } from '../../../api/types.ts';
import { groupPages } from '../../../config/workspace.js';
import { rulesText } from '../../../resources/rules.js';
import { useCollectionDirectory } from '../../../shared/collectionDirectory.ts';
import { sameFields } from '../../../shared/reconcileRows.ts';

export type RuleQuery = { start?: number; collection?: string; size?: number };

function redirectPage({ start, collection, size }: Required<RuleQuery>, total: number, collections: Collection[]) {
  if (collection && !collections.some(item => item.id === collection)) {
    return { start: 0, collection: '', size };
  }
  const last = Math.floor(Math.max(total - 1, 0) / size) * size;
  if (start > last) return { start: last, collection, size };
}

function isCatalogConflict(cause: unknown) {
  return cause instanceof Error && 'code' in cause && cause.code === 'ABORTED';
}

export function useRulePages(api: Pick<RulesApi, 'listRules'>) {
  const rules = shallowRef<Rule[]>([]);
  const directory = useCollectionDirectory<Collection>(sameFields);
  const collectionId = shallowRef('');
  const offset = shallowRef(0);
  const limit = shallowRef<number>(groupPages.regular);
  const total = shallowRef(0);
  const loaded = shallowRef(false);
  const loading = shallowRef(false);
  const error = shallowRef('');
  const notice = shallowRef('');
  const page = computed(() => Math.floor(offset.value / limit.value) + 1);
  const hasNext = computed(() => offset.value + limit.value < total.value);
  const cursors = new Map<number, string>();
  let readId = 0;

  function clearPages() {
    readId++;
    cursors.clear();
    rules.value = [];
    directory.reset();
    total.value = offset.value = 0;
    collectionId.value = error.value = notice.value = '';
    limit.value = groupPages.regular;
    loading.value = loaded.value = false;
  }

  function beginRead({ start = offset.value, collection = collectionId.value, size = limit.value }: RuleQuery) {
    const request = ++readId;
    const changed = collection !== collectionId.value || size !== limit.value;
    if (changed || !start) cursors.clear();
    if (changed || start !== offset.value) {
      loaded.value = false;
      rules.value = [];
    }
    collectionId.value = collection;
    offset.value = start;
    limit.value = size;
    loading.value = true;
    error.value = notice.value = '';
    // Old servers ignore the cursor and page by offset. Empty cursor opts in on page one.
    const cursor = start ? cursors.get(start) : '';
    return { request, start, collection, size, cursor };
  }

  async function read(query: RuleQuery = {}): Promise<void> {
    const current = beginRead(query);
    const { request, start, collection, size, cursor } = current;
    try {
      const result = await api.listRules({
        offset: start, limit: size, collectionId: collection, ...directory.query(),
        ...(cursor === undefined ? {} : { cursor }),
      });
      if (request !== readId) return;
      directory.apply(result);
      const redirect = redirectPage(current, result.total, directory.collections.value);
      if (redirect) return read(redirect);
      if (result.nextCursor) cursors.set(start + size, result.nextCursor);
      rules.value = result.rules;
      total.value = result.total;
      loaded.value = true;
    } catch (cause) {
      if (request !== readId) return;
      if (cursor && isCatalogConflict(cause)) {
        const retry = readId + 1;
        await read({ start: 0, collection, size });
        if (readId === retry && loaded.value) notice.value = rulesText.catalogChanged;
        return;
      }
      error.value = cause instanceof Error ? cause.message : rulesText.loadFailed;
    } finally {
      if (request === readId) loading.value = false;
    }
  }

  return { rules, collections: directory.collections, collectionId, offset, limit, total, loaded, loading, error, notice,
    page, hasNext, read, clearPages };
}
