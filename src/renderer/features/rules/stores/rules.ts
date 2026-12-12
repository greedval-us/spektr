import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import { useRulesApi } from '../../../api/desktop.ts';
import type { RulesApi } from '../../../api/types.ts';
import { useRulePages } from './rulePages.ts';
import { useRuleDraft } from './ruleDraft.ts';

type Payload<K extends keyof RulesApi> = Parameters<RulesApi[K]>[0];

export const useRulesStore = defineStore('rules', () => {
  const api = useRulesApi();
  const { clearPages, ...pages } = useRulePages(api);
  const editor = useRuleDraft(() => pages.collectionId.value);
  const changing = shallowRef(false);
  let generation = 0;

  function reset(preserveDraft = false) {
    generation++;
    clearPages();
    changing.value = false;
    if (!preserveDraft) editor.discardDraft();
  }

  async function change<T>(operation: () => Promise<T>, options: {
    removedId?: string | undefined;
    refresh?: (result: T) => boolean;
  } = {}): Promise<T | false> {
    if (changing.value) return false;
    const version = generation;
    changing.value = true;
    try {
      const result = await operation();
      if (generation !== version) return false;
      // A duplicate-only import keeps the current cursor. Reload on uncertain outcomes.
      if (options.refresh && !options.refresh(result)) return result;
      const collection = options.removedId === pages.collectionId.value ? '' : pages.collectionId.value;
      await pages.read({ start: 0, collection });
      return generation === version ? result : false;
    } catch (cause) {
      if (generation === version) throw cause;
      return false;
    } finally {
      if (generation === version) changing.value = false;
    }
  }

  async function commit(operation: () => Promise<unknown>, removedId?: string) {
    return (await change(operation, { removedId })) !== false;
  }

  return {
    ...pages, ...editor, changing, reset,
    saveRule: (input: Payload<'saveRule'>) => commit(() => api.saveRule(input)),
    importRules: (input: Payload<'importRules'>) => change(() => api.importRules(input), {
      refresh: result => result.added !== 0 || Boolean(result.error),
    }),
    deleteRule: (input: Payload<'deleteRule'>) => commit(() => api.deleteRule(input)),
    saveCollection: (input: Payload<'saveCollection'>) => commit(() => api.saveCollection(input)),
    deleteCollection: (input: Payload<'deleteCollection'>) => commit(() => api.deleteCollection(input), input.id),
  };
});
