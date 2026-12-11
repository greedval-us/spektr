<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { rulesText as text } from '../resources/rules.js';
import { importText } from '../resources/ruleImport.js';
import { actions } from '../resources/workspace.js';
import { useRulesStore } from '../stores/rules.js';
import GroupPagination from './GroupPagination.vue';
import RuleDialog from './RuleDialog.vue';
import RuleImportDialog from './RuleImportDialog.vue';
import { useGroupPageSize } from './useGroupPageSize.js';

defineProps({ tab: { type: String, required: true } });
const store = useRulesStore();
const pageSize = useGroupPageSize();
const dialog = ref(null);
const addButton = ref(null);
const notice = ref('');
const busy = computed(() => store.loading || store.changing);
const names = computed(() => new Map(store.collections.map(item => [item.id, item.name])));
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

function refresh() {
  notice.value = '';
  return store.read({ size: pageSize.value, start: pageSize.value === store.limit ? store.offset : 0 });
}

function filter(event) {
  notice.value = '';
  store.read({ collection: event.target.value, start: 0 });
}

function paginate(direction) {
  notice.value = '';
  store.read({ start: store.offset + (direction === 'next' ? store.limit : -store.limit) });
}

onMounted(refresh);
watch(pageSize, refresh);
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
  <template v-if="tab === 'entries'">
    <div class="rules-filter-row">
      <label class="preference-label rules-filter" for="rules-filter">{{ text.collection }}
        <select id="rules-filter" class="ui-select" :value="store.collectionId" :disabled="busy" @change="filter">
          <option value="">{{ text.all }}</option>
          <option v-for="item in store.collections" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>
      <span v-if="store.loaded" class="field-hint">{{ text.count(store.total) }}</span>
    </div>
    <ul v-if="store.rules.length" class="workspace-list">
      <li v-for="rule in store.rules" :key="rule.kind + rule.id" :data-rule-id="rule.id" :data-rule-kind="rule.kind">
        <div class="rule-content">
          <strong>{{ rule.value }}</strong>
          <div class="rule-meta field-hint">
            <span>{{ text[rule.kind] }}</span><span>{{ text.priorityLabel(rule.priority) }}</span>
            <span>{{ names.get(rule.collectionId) || text.none }}</span>
            <span v-if="rule.enabled === false">{{ text.disabled }}</span>
          </div>
          <p v-if="rule.comment" class="rule-comment">{{ rule.comment }}</p>
        </div>
        <div class="target-actions">
          <button type="button" class="ui-button target-text-action" data-rule-edit
            :disabled="busy" @click="open('rule', rule)">{{ text.edit }}</button>
          <button type="button" class="ui-button session-cleanup-button" data-rule-delete
            :disabled="busy" @click="open('deleteRule', rule)">{{ text.remove }}</button>
        </div>
      </li>
    </ul>
    <p v-else-if="store.loaded" class="field-hint">{{ store.collectionId ? text.emptyCollection : text.empty }}</p>
    <GroupPagination v-if="store.loaded" scope="rules" :label="text.navigation" :page="store.page"
      :has-next="store.hasNext" :busy="busy" @navigate="paginate" />
  </template>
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
