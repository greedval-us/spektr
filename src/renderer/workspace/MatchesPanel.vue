<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ruleLimits } from '../../shared/config/ruleCatalog.js';
import { matchKinds } from '../../shared/config/telegram.js';
import { matchFeed } from '../config/workspace.js';
import { matchesText as text } from '../resources/matches.js';
import { rulesText } from '../resources/rules.js';
import { actions } from '../resources/workspace.js';
import { useMatchesStore } from '../stores/matches.js';
import GroupPagination from './GroupPagination.vue';
import MatchRow from './MatchRow.vue';
import { observeVisibleMatches } from './observeVisibleMatches.js';
import { createPagePolling } from './pagePolling.js';

const store = useMatchesStore();
const body = ref<HTMLTableSectionElement | null>(null);
watch([body, () => store.items], ([element, items], _, onCleanup) => {
  onCleanup(observeVisibleMatches(element, items, store.markVisible));
}, { flush: 'post' });
const error = ref('');
const invalidPriority = ref(false);
const filtered = computed(() => Object.values(store.filters).some(Boolean));
const search = computed({
  get: () => store.filters.search,
  set: value => filter('search', value, matchFeed.searchDelayMs),
});
let polling: ReturnType<typeof createPagePolling>;
let debounce: ReturnType<typeof setTimeout>;

async function read(direction = 'current') {
  const owner = polling;
  await store.readPage(direction);
  if (owner === polling) error.value = '';
}

function startPolling(delay = 0) {
  clearTimeout(debounce);
  polling?.stop();
  polling = createPagePolling(() => read(), cause => { error.value = cause?.message || text.loadFailed; });
  if (delay) debounce = setTimeout(() => polling.refresh(), delay);
  else polling.refresh();
}

function filter(key: string, value: string, delay = 0) {
  store.setFilters({ [key]: value });
  error.value = '';
  startPolling(delay);
}

function priorityInput(event: Event) {
  const field = event.target as HTMLInputElement;
  invalidPriority.value = !field.validity.valid;
  if (field.validity.valid) filter('minPriority', field.value === '' ? '' : String(field.valueAsNumber), matchFeed.searchDelayMs);
}

function refresh(direction = 'current') {
  clearTimeout(debounce);
  polling.refresh(() => read(direction));
}

onMounted(() => startPolling());
onBeforeUnmount(() => {
  clearTimeout(debounce);
  polling?.stop();
});
</script>

<template>
  <div class="match-filters">
    <label class="preference-label" for="matches-search">{{ text.search }}
      <input id="matches-search" v-model="search" class="server-input" type="search" :placeholder="text.searchHint" />
    </label>
    <label class="preference-label" for="matches-kind">{{ text.kind }}
      <select id="matches-kind" class="ui-select" :value="store.filters.kind"
        @change="filter('kind', ($event.target as HTMLSelectElement).value)">
        <option value="">{{ text.allKinds }}</option>
        <option v-for="kind in matchKinds" :key="kind" :value="kind">{{ text[kind] }}</option>
      </select>
    </label>
    <label class="preference-label" for="matches-collection">{{ rulesText.collection }}
      <select id="matches-collection" class="ui-select" :value="store.filters.collection"
        @change="filter('collection', ($event.target as HTMLSelectElement).value)">
        <option value="">{{ rulesText.all }}</option>
        <option v-for="collection in store.collections" :key="collection" :value="collection">{{ collection }}</option>
      </select>
    </label>
    <label class="preference-label" for="matches-priority">{{ text.minPriority }}
      <input id="matches-priority" class="server-input" type="number" :min="ruleLimits.minPriority" step="1" :max="ruleLimits.maxPriority"
        :placeholder="text.anyPriority" :value="store.filters.minPriority" :aria-invalid="invalidPriority"
        :aria-describedby="invalidPriority ? 'matches-priority-error' : undefined" @input="priorityInput" />
    </label>
  </div>
  <p v-if="invalidPriority" id="matches-priority-error" class="field-hint server-error" role="alert">
    {{ text.priorityHint(ruleLimits.minPriority, ruleLimits.maxPriority) }}
  </p>
  <div class="queue-toolbar">
    <GroupPagination scope="matches" :label="text.navigation" :page="store.pageNumber" :has-next="!!store.nextBeforeId"
      :busy="store.loading" @navigate="refresh" />
    <button type="button" class="ui-button action-button queue-refresh" :disabled="store.loading"
      @click="refresh()">{{ actions.refresh }}</button>
  </div>
  <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
  <table v-if="store.items.length" class="match-table" aria-labelledby="matches-heading">
    <colgroup><col class="match-source-column" /><col /><col class="match-rules-column" /></colgroup>
    <thead><tr><th scope="col">{{ text.source }}</th><th scope="col">{{ text.content }}</th><th scope="col">{{ text.reasons }}</th></tr></thead>
    <tbody ref="body"><MatchRow v-for="item in store.items" :key="item.id" :item="item" /></tbody>
  </table>
  <p v-else-if="store.loaded && !error" class="field-hint" role="status">{{ filtered ? text.filteredEmpty : text.empty }}</p>
  <p v-else-if="!error" class="field-hint" role="status">{{ text.loading }}</p>
</template>
