<script setup>
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import { rulesText as text } from '../resources/rules.js';
import { importText } from '../resources/ruleImport.js';
import { actions } from '../resources/workspace.js';
import { useRulesStore } from '../stores/rules.js';
import RuleEntryList from './RuleEntryList.vue';
import RuleDialog from './RuleDialog.vue';
import RuleImportDialog from './RuleImportDialog.vue';
import { useGroupPageSize } from './useGroupPageSize.js';

defineProps({ tab: { type: String, required: true } });
const store = useRulesStore();
const pageSize = useGroupPageSize();
const dialog = shallowRef(null);
const addButton = useTemplateRef('addButton');
const notice = shallowRef('');
const busy = computed(() => store.loading || store.changing);
let opener;

function open(mode, item = null) {
  opener = document.activeElement;
  dialog.value = { mode, item };
  notice.value = '';
}

async function close(message) {
  dialog.value = null;
  notice.value = message || '';
  await nextTick();
  (opener?.isConnected ? opener : addButton.value)?.focus();
}

function read(options) {
  notice.value = '';
  return store.read(options);
}

function refresh() {
  return read({ size: pageSize.value, start: pageSize.value === store.limit ? store.offset : 0 });
}

watch(pageSize, refresh, { immediate: true });
</script>

<template>
  <div class="queue-toolbar">
    <button v-if="tab === 'entries'" id="rules-new" ref="addButton" type="button" class="ui-button action-button action-primary"
      :disabled="busy" @click="open('rule')">{{ text.add }}</button>
    <button v-else id="collection-new" ref="addButton" type="button" class="ui-button action-button action-primary"
      :disabled="busy" @click="open('collection')">{{ text.createCollection }}</button>
    <button v-if="tab === 'entries'" id="rules-import" type="button" class="ui-button action-button"
      :disabled="busy" @click="open('import')">{{ importText.open }}</button>
    <button type="button" class="ui-button action-button queue-refresh" :disabled="busy" @click="refresh">{{ actions.refresh }}</button>
  </div>
  <RuleEntryList v-if="tab === 'entries'" :busy="busy" @read="read"
    @edit="open('rule', $event)" @remove="open('deleteRule', $event)" />
  <template v-else>
    <ul v-if="store.collections.length" class="workspace-list">
      <li v-for="item in store.collections" :key="item.id" :data-collection-id="item.id">
        <strong>{{ item.name }}</strong>
        <div class="target-actions">
          <button type="button" class="ui-button target-text-action" data-collection-edit
            :disabled="busy" @click="open('collection', item)">{{ text.rename }}</button>
          <button type="button" class="ui-button session-cleanup-button" data-collection-delete
            :disabled="busy" @click="open('deleteCollection', item)">{{ text.remove }}</button>
        </div>
      </li>
    </ul>
    <p v-else-if="store.loaded" class="field-hint">{{ text.noCollections }}</p>
  </template>
  <p v-if="store.loading && !store.loaded" class="field-hint" role="status">{{ text.loading }}</p>
  <p v-if="store.error" class="field-hint server-error" role="alert">{{ store.error }}</p>
  <p v-if="notice" class="field-hint" role="status">{{ notice }}</p>
  <RuleImportDialog v-if="dialog?.mode === 'import'" @close="close" />
  <RuleDialog v-else-if="dialog" :mode="dialog.mode" :item="dialog.item" @close="close" />
</template>
