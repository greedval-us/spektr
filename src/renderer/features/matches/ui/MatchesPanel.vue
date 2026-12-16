<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { usePreferencesStore } from '../../../stores/preferences.ts';
import { matchSortFields } from '../../../../shared/contracts/matches.js';
import { ruleLimits } from '../../../../shared/config/ruleCatalog.js';
import { matchKinds } from '../../../../shared/config/telegram.js';
import { matchFeed } from '../../../config/workspace.js';
import { matchesText as text } from '../../../resources/matches.js';
import { rulesText } from '../../../resources/rules.js';
import { actions } from '../../../resources/workspace.js';
import { useMatchesStore } from '../stores/matches.ts';
import DirectorySelect from '../../../shared/DirectorySelect.vue';
import GroupPagination from '../../../shared/GroupPagination.vue';
import ReviewFilters from './ReviewFilters.vue';
import { defaults } from '../review.ts';
import MatchRow from './MatchRow.vue';
import { observeVisibleMatches } from '../observeVisibleMatches.ts';
import { useMatchPages } from '../useMatchPages.ts';
import { provideMatchHighlighter } from '../useMatchBody.ts';

provideMatchHighlighter();
const store = useMatchesStore();
const preferences = usePreferencesStore();
if (!store.filters.review) store.setFilters({ ...preferences.settings?.matchOrder, review: { ...defaults } });
watch([() => store.filters.sortBy, () => store.filters.ascending], ([sortBy = '', ascending = false]) => {
  void preferences.setPreference('matchOrder', { sortBy, ascending });
});
const body = ref<HTMLTableSectionElement | null>(null);
watch([body, () => store.items], ([element, items], _, onCleanup) => {
  onCleanup(observeVisibleMatches(element, items, store.markVisible));
}, { flush: 'post' });
const { error, filter, refresh, apply } = useMatchPages(store);
const invalidPriority = ref(false);
const priorityInputElement = ref<HTMLInputElement | null>(null);
const collections = computed(() => store.collections.map(name => ({ id: name, name })));
const sortLabels = {
  '': 'Порядок регистрации', sentAt: 'Дата сообщения', detectedAt: 'Дата обнаружения',
  priority: 'Приоритет', senderId: 'ID автора', sender: 'Имя автора', chatTitle: 'Название чата',
  kind: 'Тип записи', count: 'Число правил', viewed: 'Просмотрено',
};
const columns = [
  { label: 'Время', field: 'sentAt', name: 'time' },
  { label: 'Чат и автор', field: 'chatTitle', name: 'source' },
  { label: 'Сообщение', field: null, name: 'content' },
  { label: 'Правила', field: 'count', name: 'rule' },
  { label: 'Приоритет', field: 'priority', name: 'rank' },
  { label: 'Статус', field: null, name: 'state' },
  { label: '', field: null, name: 'toggle' },
] as const;

function sortColumn(field: typeof matchSortFields[number]) {
  apply({ sortBy: field, ascending: store.filters.sortBy === field ? !store.filters.ascending : field === 'chatTitle' });
}

function sortInput(event: Event) {
  const field = (event.target as HTMLSelectElement).value;
  filter('sortBy', matchSortFields.find(key => key === field) ?? '');
}
watch(() => store.pageNumber, () => body.value?.closest('.match-results')?.scrollTo({ top: 0 }), { flush: 'post' });
const expandedId = ref('');
watch(() => store.items, rows => {
  if (!rows.some(item => item.id === expandedId.value)) expandedId.value = '';
});
const direction = computed(() => store.filters.sortBy === 'viewed'
  ? store.filters.ascending ? 'Сначала непросмотренные' : 'Сначала просмотренные'
  : store.filters.ascending ? 'По возрастанию' : 'По убыванию');
const filterCount = computed(() => {
  const { kind, collection, minPriority, review } = store.filters;
  return [kind, collection, minPriority, ...Object.values(review ?? {})].filter(Boolean).length;
});
function resetFilters() {
  invalidPriority.value = false;
  if (priorityInputElement.value) priorityInputElement.value.value = '';
  apply({ kind: '', collection: '', minPriority: '', review: { ...defaults } });
}
const search = computed({
  get: () => store.filters.search,
  set: value => filter('search', value, matchFeed.searchDelayMs),
});
function kindInput(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  filter('kind', Object.values(matchKinds).find(kind => kind === value) ?? '');
}
function priorityInput(event: Event) {
  const field = event.target as HTMLInputElement;
  invalidPriority.value = !field.validity.valid;
  if (field.validity.valid) filter('minPriority', field.value === '' ? '' : String(field.valueAsNumber), matchFeed.searchDelayMs);
}
</script>

<template>
  <div class="match-toolbar">
    <label class="session-search">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"
        aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" stroke-linecap="round" /></svg>
      <input id="matches-search" v-model="search" class="server-input" type="search" :aria-label="text.search" :placeholder="text.searchHint" />
    </label>
    <div class="match-order">
      <select id="matches-order" class="ui-select" aria-label="Сортировка" :value="store.filters.sortBy ?? ''" @change="sortInput">
        <option v-for="field in matchSortFields" :key="field" :value="field">{{ sortLabels[field] }}</option>
      </select>
      <button type="button" class="ui-button action-button" :title="direction" :aria-label="direction"
        @click="filter('ascending', !store.filters.ascending)">
        <svg width="17" height="17" viewBox="0 0 20 20" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"
          stroke-width="1.6" fill="none" aria-hidden="true">
          <path d="M2 4h8M2 9h6M2 14h4" /><path :d="store.filters.ascending ? 'M15 16V4m-3 3 3-3 3 3' : 'M15 4v12m-3-3 3 3 3-3'" />
        </svg>
      </button>
    </div>
    <GroupPagination scope="matches" :label="text.navigation" :page="store.pageNumber" :has-next="!!store.nextBeforeId"
      :busy="store.loading" @navigate="refresh" />
    <button type="button" class="ui-button action-button queue-refresh" :disabled="store.loading"
      :title="actions.refresh" :aria-label="actions.refresh" @click="refresh()">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
        <path d="M13.5 6a5.7 5.7 0 1 0 0 4M14 2v4h-4" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>
    </button>
    <ReviewFilters :key="JSON.stringify(store.filters.review)" :count="filterCount" @apply="apply($event)" @reset="resetFilters">
      <div class="match-filters">
        <label class="preference-label" for="matches-kind">{{ text.kind }}
          <select id="matches-kind" class="ui-select" :value="store.filters.kind" @change="kindInput">
            <option value="">{{ text.allKinds }}</option>
            <option v-for="kind in matchKinds" :key="kind" :value="kind">{{ text[kind] }}</option>
          </select>
        </label>
        <DirectorySelect id="matches-collection" :model-value="store.filters.collection" :label="rulesText.collection"
          :items="collections" @update:model-value="filter('collection', $event)">
          <option value="">{{ rulesText.all }}</option>
        </DirectorySelect>
        <label class="preference-label" for="matches-priority">{{ text.minPriority }}
          <input id="matches-priority" ref="priorityInputElement" class="server-input" type="number" :min="ruleLimits.minPriority" step="1" :max="ruleLimits.maxPriority"
            :placeholder="text.anyPriority" :value="store.filters.minPriority" :aria-invalid="invalidPriority"
            :aria-describedby="invalidPriority ? 'matches-priority-error' : undefined" @input="priorityInput" />
        </label>
      </div>
      <p v-if="invalidPriority" id="matches-priority-error" class="field-hint server-error" role="alert">
        {{ text.priorityHint(ruleLimits.minPriority, ruleLimits.maxPriority) }}
      </p>
    </ReviewFilters>
  </div>
  <button v-if="store.filters.review?.thread" class="ui-button action-button"
    @click="filter('review', { ...store.filters.review, thread: '' })">Снять фильтр ветки</button>
  <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
  <div v-if="store.items.length" class="result-pane match-results" role="region" aria-labelledby="matches-heading" tabindex="0">
    <table class="match-table" aria-labelledby="matches-heading">
      <colgroup><col v-for="column in columns" :key="column.name" :class="'match-col-' + column.name" /></colgroup>
      <thead>
        <tr>
          <th v-for="column in columns" :key="column.name" scope="col" :class="'match-' + column.name"
            :aria-sort="column.field === store.filters.sortBy ? (store.filters.ascending ? 'ascending' : 'descending') : undefined">
            <button v-if="column.field" type="button" class="ui-button" :data-sort="column.field"
              :title="'Сортировать · ' + sortLabels[column.field]" @click="sortColumn(column.field)">
              {{ column.label }}
              <span aria-hidden="true">{{ column.field === store.filters.sortBy ? (store.filters.ascending ? '↑' : '↓') : '↕' }}</span>
            </button>
            <template v-else>{{ column.label }}</template>
          </th>
        </tr>
      </thead>
      <tbody ref="body"><MatchRow v-for="item in store.items" :key="item.id" :item="item"
        :expanded="expandedId === item.id" @toggle="expandedId = expandedId === item.id ? '' : item.id" @saved="refresh()"
        @thread="filter('review', { ...defaults, ...store.filters.review, thread: $event, grouping: '' })" /></tbody>
    </table>
  </div>
  <p v-else-if="store.loaded && !error" class="field-hint" role="status">{{ filterCount || search ? text.filteredEmpty : text.empty }}</p>
  <p v-else-if="!error" class="field-hint" role="status">{{ text.loading }}</p>
</template>
