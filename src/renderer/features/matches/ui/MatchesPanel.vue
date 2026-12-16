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
const filtered = computed(() => Object.entries(store.filters).some(([key, value]) =>
  key === 'ascending' || key === 'sortBy' ? false : key === 'review' && value ? Object.values(value).some(Boolean) : Boolean(value)));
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
  <div class="match-filters">
    <label class="preference-label" for="matches-search">{{ text.search }}
      <input id="matches-search" v-model="search" class="server-input" type="search" :placeholder="text.searchHint" />
    </label>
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
      <input id="matches-priority" class="server-input" type="number" :min="ruleLimits.minPriority" step="1" :max="ruleLimits.maxPriority"
        :placeholder="text.anyPriority" :value="store.filters.minPriority" :aria-invalid="invalidPriority"
        :aria-describedby="invalidPriority ? 'matches-priority-error' : undefined" @input="priorityInput" />
    </label>
  </div>
  <p v-if="invalidPriority" id="matches-priority-error" class="field-hint server-error" role="alert">
    {{ text.priorityHint(ruleLimits.minPriority, ruleLimits.maxPriority) }}
  </p>
  <div class="match-order">
    <label class="preference-label" for="matches-order">Сортировка</label>
    <select id="matches-order" class="ui-select" :value="store.filters.sortBy ?? ''" @change="sortInput">
      <option v-for="field in matchSortFields" :key="field" :value="field">{{ sortLabels[field] }}</option>
    </select>
    <button type="button" class="ui-button action-button" @click="filter('ascending', !store.filters.ascending)">
      {{ store.filters.ascending ? '↑' : '↓' }}
      <template v-if="store.filters.sortBy === 'viewed'">{{ store.filters.ascending ? 'Сначала непросмотренные' : 'Сначала просмотренные' }}</template>
      <template v-else>{{ store.filters.ascending ? 'По возрастанию' : 'По убыванию' }}</template>
    </button>
  </div>
  <button v-if="store.filters.review?.thread" class="ui-button action-button"
    @click="filter('review', { ...store.filters.review, thread: '' })">Снять фильтр ветки</button>
  <div class="queue-toolbar">
    <ReviewFilters :key="JSON.stringify(store.filters.review)" @apply="apply($event)" />
    <GroupPagination scope="matches" :label="text.navigation" :page="store.pageNumber" :has-next="!!store.nextBeforeId"
      :busy="store.loading" @navigate="refresh" />
    <button type="button" class="ui-button action-button queue-refresh" :disabled="store.loading"
      @click="refresh()">{{ actions.refresh }}</button>
  </div>
  <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
  <table v-if="store.items.length" class="match-table" aria-labelledby="matches-heading">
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
    <tbody ref="body"><MatchRow v-for="item in store.items" :key="item.id" :item="item" @saved="refresh()"
      @thread="filter('review', { ...defaults, ...store.filters.review, thread: $event, grouping: '' })" /></tbody>
  </table>
  <p v-else-if="store.loaded && !error" class="field-hint" role="status">{{ filtered ? text.filteredEmpty : text.empty }}</p>
  <p v-else-if="!error" class="field-hint" role="status">{{ text.loading }}</p>
</template>
