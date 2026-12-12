import type { Collection, Identity, Rule } from '../../api/types.ts';
import { rulesText as text } from '../../resources/rules.js';

export type RuleDialogState =
  | { mode: 'rule'; item: Rule | null; restored?: boolean }
  | { mode: 'collection'; item: Collection | null }
  | { mode: 'deleteRule'; item: Rule }
  | { mode: 'deleteCollection'; item: Collection };

export function dialogTitle(state: RuleDialogState): string {
  switch (state.mode) {
    case 'deleteRule': return text.removeRule(state.item.value);
    case 'deleteCollection': return text.removeCollection(state.item.name);
    case 'collection': return state.item ? text.renameCollection : text.createCollection;
    case 'rule': return state.item ? text.editRule : text.add;
  }
}

export function identity({ id, version }: Identity): Identity {
  return { id, version };
}
