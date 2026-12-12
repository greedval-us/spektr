<script setup lang="ts">
import { computed } from 'vue';
import type { Rule } from '../../../api/types.ts';
import { rulesText as text } from '../../../resources/rules.js';
import { useRulesStore } from '../stores/rules.ts';
import type { RuleQuery } from '../stores/rulePages.ts';
import DirectorySelect from '../../../shared/DirectorySelect.vue';
import GroupPagination from '../../../shared/GroupPagination.vue';

defineProps<{ busy: boolean }>();
const emit = defineEmits<{ edit: [item: Rule]; remove: [item: Rule]; read: [query: RuleQuery] }>();
const store = useRulesStore();
const names = computed(() => new Map(store.collections.map(item => [item.id, item.name])));

function filter(collection: string) {
  emit('read', { collection, start: 0 });
}

function paginate(direction: string) {
  emit('read', { start: store.offset + (direction === 'next' ? store.limit : -store.limit) });
}
</script>

<template>
  <div class="rules-filter-row">
    <div class="rules-filter">
      <DirectorySelect id="rules-filter" :model-value="store.collectionId" :label="text.collection"
        :items="store.collections" :disabled="busy" @update:model-value="filter">
        <option value="">{{ text.all }}</option>
      </DirectorySelect>
    </div>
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
          :disabled="busy" @click="emit('edit', rule)">{{ text.edit }}</button>
        <button type="button" class="ui-button session-cleanup-button" data-rule-delete
          :disabled="busy" @click="emit('remove', rule)">{{ text.remove }}</button>
      </div>
    </li>
  </ul>
  <p v-else-if="store.loaded" class="field-hint">{{ store.collectionId ? text.emptyCollection : text.empty }}</p>
  <GroupPagination v-if="store.loaded" scope="rules" :label="text.navigation" :page="store.page"
    :has-next="store.hasNext" :busy="busy" @navigate="paginate" />
</template>
