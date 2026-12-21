<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { usePreferencesStore } from '../../../stores/preferences.ts';
import { matchSortFields } from '../../../../shared/contracts/matches.js';
import { matchFeed } from '../../../config/workspace.js';
import { matchesText as text } from '../../../resources/matches.js';
import { actions } from '../../../resources/workspace.js';
import { useMatchesStore } from '../stores/matches.ts';
import GroupPagination from '../../../shared/GroupPagination.vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import ReviewFilters from './ReviewFilters.vue';
import { defaults } from '../review.ts';
import MatchRow from './MatchRow.vue';
import { useMatchPages } from '../useMatchPages.ts';
import { provideMatchHighlighter } from '../useMatchBody.ts';

provideMatchHighlighter();
const store = useMatchesStore();
const preferences = usePreferencesStore();
if (!store.filters.review) store.setFilters({ ...preferences.settings?.matchOrder, review: { ...defaults } });
const body = ref<HTMLTableSectionElement | null>(null);
const { error, filter, refresh, apply } = useMatchPages(store);
const sortLabels = {
  '': 'Порядок регистрации', sentAt: 'Дата публикации', detectedAt: 'Дата обнаружения',
  priority: 'Приоритет', senderId: 'ID автора', sender: 'Имя автора', chatTitle: 'Название чата',
  kind: 'Тип записи', count: 'Число правил', viewed: 'Прочитано',
};
const columns = [
  { label: 'Чат и автор', field: 'chatTitle', name: 'source' },
  { label: 'Сообщение', field: null, name: 'content' },
  { label: 'Правила', field: 'count', name: 'rule' },
  { label: 'Приоритет', field: 'priority', name: 'rank' },
  { label: 'Опубликовано', field: 'sentAt', name: 'time' },
  { label: 'Найдено', field: 'detectedAt', name: 'found' },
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
const direction = computed(() => store.filters.sortBy === 'viewed'
  ? store.filters.ascending ? 'Сначала непрочитанные' : 'Сначала прочитанные'
  : store.filters.ascending ? 'По возрастанию' : 'По убыванию');
const filterCount = computed(() => {
  const { kind, collection, minPriority, review } = store.filters;
  return [kind, collection, minPriority, ...Object.values(review ?? {})].filter(Boolean).length;
});
const search = computed({
  get: () => store.filters.search,
  set: value => filter('search', value, matchFeed.searchDelayMs),
});
async function setRead(id: string, viewed: boolean) {
  const tab = store.active;
  const changed = await store.setRead(id, viewed);
  if (changed && tab === store.active && tab.filters.unreadOnly) await refresh();
}
function resize(event: Event) {
  store.active.resize(Number((event.target as HTMLSelectElement).value));
  void refresh();
}
</script>

<template>
  <div class="match-toolbar">
    <label class="session-search">
      <ActionIcon name="search" />
      <input id="matches-search" v-model="search" class="server-input" type="search" :aria-label="text.search" :placeholder="text.searchHint" />
    </label>
    <ReviewFilters :count="filterCount" @apply="apply($event)" />
    <button type="button" class="ui-button action-button unread-toggle" :aria-pressed="!!store.filters.unreadOnly"
      aria-label="Только непрочитанные" title="Только непрочитанные" @click="filter('unreadOnly', !store.filters.unreadOnly)">
      <ActionIcon name="unread" /><span>Непрочитанные</span>
    </button>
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
    <label class="match-size" title="Строк на странице">
      <select class="ui-select" aria-label="Строк на странице" :value="store.active.pageSize" @change="resize">
        <option v-for="size in matchFeed.sizes" :key="size" :value="size">{{ size }}</option>
      </select>
    </label>
    <GroupPagination scope="matches" :label="text.navigation" :page="store.pageNumber" :has-next="!!store.nextBeforeId"
      :busy="store.loading" @navigate="refresh" />
    <button type="button" class="ui-button action-button queue-refresh" :disabled="store.loading"
      :title="actions.refresh" :aria-label="actions.refresh" @click="refresh(); store.refreshCounts().catch(() => {})">
      <ActionIcon name="refresh" />
    </button>
  </div>
  <button v-if="store.filters.review?.senderId" class="ui-button action-button"
    @click="filter('review', { ...store.filters.review, senderId: '' })">
    Отправитель · ID {{ store.filters.review.senderId }} · Снять фильтр
  </button>
  <button v-if="store.filters.review?.thread" class="ui-button action-button"
    @click="filter('review', { ...store.filters.review, thread: '' })">Снять фильтр ветки</button>
  <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
  <p v-if="store.readError" class="field-hint server-error" role="alert">
    {{ store.readError }}
    <button type="button" class="ui-button match-action" @click="store.readError = ''">Закрыть</button>
  </p>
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
              <span v-if="column.field === store.filters.sortBy" aria-hidden="true">{{ store.filters.ascending ? '↑' : '↓' }}</span>
            </button>
            <template v-else>{{ column.label }}</template>
          </th>
        </tr>
      </thead>
      <tbody ref="body"><MatchRow v-for="item in store.items" :key="item.id" :item="item"
        :reading="store.isMarking(item.id)" @read="setRead" @saved="store.invalidateTabCounts(); refresh()"
        @thread="filter('review', { ...defaults, ...store.filters.review, thread: $event, grouping: '' })" /></tbody>
    </table>
  </div>
  <p v-else-if="store.loaded && !error" class="field-hint" role="status">{{ store.filters.unreadOnly ? 'Нет непрочитанных совпадений.' : filterCount || search ? text.filteredEmpty : text.empty }}</p>
  <p v-else-if="!error" class="field-hint" role="status">{{ text.loading }}</p>
</template>
