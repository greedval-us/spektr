<script setup lang="ts">
import { navigateRows } from '../../../shared/rowNavigation.ts';
import { computed } from 'vue';
import type { Rule } from '../../../api/types.ts';
import { rulesText as text } from '../../../resources/rules.js';
import { useRulesStore } from '../stores/rules.ts';
import type { RuleQuery } from '../stores/rulePages.ts';
import CatalogActions from './CatalogActions.vue';
import ExpandableText from '../../../shared/ExpandableText.vue';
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
      <DirectorySelect id="rules-filter" :model-value="store.collectionId" :label="text.collection" :aria-label="text.collection"
        reset-label="Все коллекции"
        :items="store.collections" :disabled="busy" @update:model-value="filter">
        <option value="">{{ text.all }}</option>
      </DirectorySelect>
    </div>
    <span v-if="store.loaded" class="field-hint">{{ text.count(store.total) }}</span>
  </div>
  <ul v-if="store.rules.length" :key="store.page" :aria-label="text.navigation" class="workspace-list result-pane catalog-list" @keydown="navigateRows">
    <li v-for="rule in store.rules" :key="rule.kind + rule.id" :data-rule-id="rule.id" :data-rule-kind="rule.kind">
      <div class="rule-content">
        <ExpandableText class="rule-value" :text="rule.value" />
        <div class="rule-meta field-hint">
          <span class="rule-kind" :title="text[rule.kind]">{{ rule.kind === 'sender' ? 'ID' : 'Фраза' }}</span>
          <span>{{ text.priorityLabel(rule.priority) }}</span>
          <span v-if="rule.enabled === false" class="server-error">{{ text.disabled }}</span>
        </div>
        <ExpandableText class="rule-collection field-hint" :text="names.get(rule.collectionId) || text.none" />
        <ExpandableText v-if="rule.comment" class="rule-comment" :text="rule.comment" />
      </div>
      <CatalogActions kind="rule" :name="rule.value" :busy="busy" @edit="emit('edit', rule)" @remove="emit('remove', rule)" />
    </li>
  </ul>
  <p v-else-if="store.loaded" class="field-hint">{{ store.collectionId ? text.emptyCollection : text.empty }}</p>
  <GroupPagination v-if="store.loaded" scope="rules" :label="text.navigation" :page="store.page"
    :has-next="store.hasNext" :busy="busy" @navigate="paginate" />
</template>
