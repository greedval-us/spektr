import { shallowRef } from 'vue';
import type { Rule, RuleInput } from '../../../api/types.ts';
import { ruleLimits } from '../../../../shared/config/ruleCatalog.js';

export type RuleFields = Required<RuleInput>;
type Draft = { original: Rule | null; fields: RuleFields };

export function useRuleDraft(defaultCollection: () => string) {
  const draft = shallowRef<Draft | null>(null);

  function beginDraft(original: Rule | null) {
    const fields: RuleFields = original
      ? { kind: original.kind, value: original.value, comment: original.comment,
        priority: original.priority, collectionId: original.collectionId }
      : { kind: 'phrase', value: '', comment: '', priority: ruleLimits.defaultPriority, collectionId: defaultCollection() };
    draft.value = { original, fields };
  }

  function editDraft(fields: RuleFields) {
    if (draft.value) draft.value = { ...draft.value, fields };
  }

  function discardDraft() {
    draft.value = null;
  }

  return { draft, beginDraft, editDraft, discardDraft };
}
