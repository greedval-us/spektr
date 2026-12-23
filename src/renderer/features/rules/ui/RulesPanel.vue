<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import { rulesText as text } from '../../../resources/rules.js';
import { importText } from '../../../resources/ruleImport.js';
import { actions } from '../../../resources/workspace.js';
import { ruleTabs, type RuleTab } from '../../../resources/navigation.ts';
import { useRulesStore } from '../stores/rules.ts';
import type { RuleQuery } from '../stores/rulePages.ts';
import type { RuleDialogState } from '../ruleDialog.ts';
import RulePreview from './RulePreview.vue';
import DictionaryDialog from './DictionaryDialog.vue';
import CollectionList from './CollectionList.vue';
import RuleEntryList from './RuleEntryList.vue';
import RuleDialog from './RuleDialog.vue';
import RuleImportDialog from './RuleImportDialog.vue';
import { useGroupPageSize } from '../../../shared/useGroupPageSize.ts';

const props = defineProps<{ tab: RuleTab }>();
const entries = computed(() => props.tab === ruleTabs.entries.id);
const store = useRulesStore();
const pageSize = useGroupPageSize();
type Dialog = RuleDialogState | { mode: 'import' } | { mode: 'dictionary' };
const dialog = shallowRef<Dialog | null>(entries.value && store.draft
  ? { mode: 'rule', item: store.draft.original, restored: true } : null);
const addButton = useTemplateRef('addButton');
const notice = shallowRef('');
const busy = computed(() => store.loading || store.changing);
let opener: HTMLElement | null = null;

function open(state: Dialog) {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (state.mode === 'rule') store.beginDraft(state.item);
  dialog.value = state;
  notice.value = '';
}

async function close(message?: string) {
  if (dialog.value?.mode === 'rule') store.discardDraft();
  dialog.value = null;
  notice.value = message || '';
  await nextTick();
  (opener?.isConnected ? opener : addButton.value)?.focus();
}

function read(options: RuleQuery) {
  notice.value = '';
  return store.read(options);
}

function refresh() {
  return read({ size: pageSize.value, start: pageSize.value === store.limit ? store.offset : 0 });
}

watch(pageSize, refresh, { immediate: true });
</script>

<template>
  <div class="queue-toolbar catalog-toolbar">
    <button v-if="entries" id="rules-new" :aria-label="text.add" :title="text.add" ref="addButton" type="button" class="ui-button action-button action-primary"
      :disabled="busy" @click="open({ mode: 'rule', item: null })"><ActionIcon name="add" /><span>{{ text.add }}</span></button>
    <button v-else id="collection-new" :aria-label="text.createCollection" :title="text.createCollection" ref="addButton" type="button" class="ui-button action-button action-primary"
      :disabled="busy" @click="open({ mode: 'collection', item: null })"><ActionIcon name="add" /><span>{{ text.createCollection }}</span></button>
    <button v-if="entries" id="rules-import" :aria-label="importText.open" :title="importText.open" type="button" class="ui-button action-button"
      :disabled="busy" @click="open({ mode: 'import' })"><ActionIcon name="importFile" /><span>{{ importText.open }}</span></button>
    <button v-if="entries" id="rules-dictionary" aria-label="Словарь" title="Словарь" type="button" class="ui-button action-button"
      :disabled="busy" @click="open({ mode: 'dictionary' })"><ActionIcon name="journal" /><span>Словарь</span></button>
    <RulePreview v-if="entries" />
    <button type="button" class="ui-button action-button queue-refresh" :title="actions.refresh" :aria-label="actions.refresh" :disabled="busy" @click="refresh"><ActionIcon name="refresh" /></button>
  </div>
  <RuleEntryList v-if="entries" :busy="busy" @read="read"
    @edit="open({ mode: 'rule', item: $event })" @remove="open({ mode: 'deleteRule', item: $event })" />
  <template v-else>
    <CollectionList v-if="store.collections.length" :items="store.collections" :busy="busy"
      @edit="open({ mode: 'collection', item: $event })" @remove="open({ mode: 'deleteCollection', item: $event })" />
    <p v-else-if="store.loaded" class="field-hint">{{ text.noCollections }}</p>
  </template>
  <p v-if="store.loading && !store.loaded" class="field-hint" role="status">{{ text.loading }}</p>
  <p v-if="store.error" class="field-hint server-error" role="alert">{{ store.error }}</p>
  <p v-if="notice || store.notice" class="field-hint" role="status">{{ notice || store.notice }}</p>
  <DictionaryDialog v-if="dialog?.mode === 'dictionary'" @close="close" />
  <RuleImportDialog v-else-if="dialog?.mode === 'import'" @close="close" />
  <RuleDialog v-else-if="dialog" :state="dialog" @close="close" />
</template>
