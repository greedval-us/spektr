<script setup lang="ts">
import { computed } from 'vue';
import { rulesText as text } from '../resources/rules.js';
import { useRulesStore } from '../stores/rules.js';
import GroupPagination from './GroupPagination.vue';

defineProps<{ busy: boolean }>();
const emit = defineEmits(['edit', 'remove', 'read']);
const store = useRulesStore();
const names = computed(() => new Map(store.collections.map(item => [item.id, item.name])));

function filter(event: Event) {
  emit('read', { collection: (event.target as HTMLSelectElement).value, start: 0 });
}

function paginate(direction: string) {
  emit('read', { start: store.offset + (direction === 'next' ? store.limit : -store.limit) });
}
</script>

<template>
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
