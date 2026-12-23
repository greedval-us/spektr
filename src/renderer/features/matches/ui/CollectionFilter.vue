<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import SearchField from '../../../shared/SearchField.vue';
import { computed, ref, watch } from 'vue';
import GroupPagination from '../../../shared/GroupPagination.vue';
import { useDirectoryPage } from '../../../shared/directoryPage.ts';

const props = defineProps<{ items: readonly string[] }>();
const selected = defineModel<string[]>({ required: true });
const selectedOnly = ref(false);
const rows = computed(() => (selectedOnly.value ? selected.value : props.items).map(name => ({ id: name, name })));
const { visible, search, large, page, hasNext, navigate } = useDirectoryPage(() => rows.value, { size: 12 });

watch(() => selected.value.length, count => {
  if (!count) selectedOnly.value = false;
});
watch(selectedOnly, () => {
  search.value = '';
  page.value = 1;
});
</script>

<template>
  <details id="matches-collection" open>
    <summary>Коллекции<span v-if="selected.length"> · выбрано {{ selected.length }}</span></summary>
    <div class="controls">
      <button class="ui-button view" type="button" :aria-pressed="!selectedOnly" @click="selectedOnly = false">
        Все · {{ items.length }}
      </button>
      <button class="ui-button view" type="button" :aria-pressed="selectedOnly" :disabled="!selected.length" @click="selectedOnly = true">
        Выбрано · {{ selected.length }}
      </button>
      <SearchField v-if="large" v-model="search" placeholder="Поиск коллекций"
        aria-label="Поиск коллекций" @keydown.enter.prevent />
      <button type="button" class="ui-button match-action" aria-label="Снять выбор" title="Снять выбор"
        :disabled="!selected.length" @click="selected = []">
        <ActionIcon name="close" /><span>Снять выбор</span>
      </button>
    </div>
    <div class="options">
      <label v-for="item in visible" :key="item.id">
        <bdi>{{ item.name }}</bdi>
        <input v-model="selected" type="checkbox" :value="item.id" />
      </label>
      <span v-if="!visible.length" class="field-hint" role="status">Коллекции не найдены</span>
    </div>
    <GroupPagination scope="directory" :page="page" :has-next="hasNext" :busy="false"
      label="Коллекции" @navigate="navigate" />
  </details>
</template>

<style scoped>
details { min-width: 0; margin: 0; padding: 8px; border: 1px solid var(--line); border-radius: var(--radius-control); }
.controls, label { display: flex; align-items: center; gap: 6px; }
.controls { flex-wrap: wrap; margin-bottom: 6px; }
.view { min-height: 28px; padding: 2px 7px; font-weight: 550; color: var(--muted); font-variant-numeric: tabular-nums; }
.view[aria-pressed=true] { color: var(--accent); background: var(--accent-soft); }
.match-action { margin-inline-start: auto; }
.match-action svg { display: none; }
summary { font-weight: 600; cursor: pointer; color: var(--accent); }
details[open] summary { margin-bottom: 5px; }
details[open] summary span { display: none; }
.controls .search-field { min-width: 0; flex: 1 1 13em; }
.options { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr)); gap: 2px 8px; }
label { justify-content: space-between; padding: 4px 7px; border-radius: var(--radius-control); overflow-wrap: anywhere; }
label:hover { background: var(--row-hover); }
label:has(:checked) { background: var(--accent-soft); color: var(--accent); }
.options .field-hint { grid-column: 1 / -1; }
@container modal (max-width: 26em) {
  .match-action span { display: none; }
  .match-action svg { display: block; }
  .options { display: flex; flex-wrap: wrap; gap: 2px 5px; }
  .options label { flex: 1 0 auto; min-width: 45%; max-width: 100%; padding: 3px 5px; }
}
@container modal (max-width: 40em) {
  .controls .search-field { order: 1; flex-basis: 100%; }
  .controls { gap: 4px; }
}
</style>
