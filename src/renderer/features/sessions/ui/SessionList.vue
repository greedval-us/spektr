<script setup lang="ts">
import { navigateRows } from '../../../shared/rowNavigation.ts';
import { nextTick, useTemplateRef, watch } from 'vue';
import type { Session } from '../../../api/types.ts';
import type { SessionDialogKind } from '../useSessionDialogs.ts';
import type { PageDirection } from '../../../shared/cursorPagination.ts';
import { sessionText } from '../../../resources/sessions.js';
import GroupPagination from '../../../shared/GroupPagination.vue';
import FilterReset from '../../../shared/FilterReset.vue';
import SearchField from '../../../shared/SearchField.vue';
import { useSessionPages } from '../useSessionPages.ts';
import SessionRow from './SessionRow.vue';

const props = defineProps<{ sessions: readonly Session[]; busy: boolean }>();
const emit = defineEmits<{
  dialog: [kind: SessionDialogKind, session: Session, button: HTMLButtonElement];
  connect: [name: string];
  participation: [session: Session, enabled: boolean];
}>();

const searchBox = useTemplateRef('searchBox');
const list = useTemplateRef<HTMLUListElement>('list');
const { search, filter, counts, page, visible, hasNext, navigate } = useSessionPages(() => props.sessions);

async function changePage(direction: Exclude<PageDirection, 'current'>) {
  navigate(direction);
  await nextTick();
  list.value?.scrollTo({ top: 0 });
  list.value?.focus();
}

watch([filter, search], () => list.value?.scrollTo({ top: 0 }));

watch(() => props.sessions, async () => {
  if (!list.value?.contains(document.activeElement)) return;
  await nextTick();
  if (document.activeElement === document.body) (list.value ?? searchBox.value)?.focus();
});

function reset() {
  filter.value = 'all';
  search.value = '';
  searchBox.value?.focus();
}
</script>

<template>
  <div v-if="sessions.length > 1 || search || filter !== 'all'" class="session-filters">
    <div role="group" class="session-status-filters" :aria-label="sessionText.filter">
      <button v-for="(label, key) in sessionText.filters" :key="key" class="ui-button" type="button"
        :data-session-filter="key" :aria-pressed="filter === key" @click="filter = key">
        {{ label }} <span>{{ counts[key] }}</span>
      </button>
    </div>
    <select v-model="filter" class="ui-select session-status-select" :class="{ filtered: filter !== 'all' }" :aria-label="sessionText.filter">
      <option v-for="(label, key) in sessionText.filters" :key="key" :value="key">{{ label }} · {{ counts[key] }}</option>
    </select>
    <SearchField ref="searchBox" v-model="search" data-session-search :placeholder="sessionText.search" :aria-label="sessionText.search" autocomplete="off" />
    <FilterReset v-if="filter !== 'all' && search" :label="sessionText.reset" @click="reset" />
    <GroupPagination scope="sessions" :label="sessionText.pages" :page="page" :has-next="hasNext" @navigate="changePage" />
  </div>
  <ul v-if="visible.length" ref="list" tabindex="-1" class="session-list result-pane" @keydown="navigateRows" :aria-label="sessionText.list">
    <SessionRow v-for="session in visible" :key="session.accountName" :session="session" :busy="busy"
      @dialog="(kind, trigger) => emit('dialog', kind, session, trigger)"
      @connect="emit('connect', session.accountName)" @participation="emit('participation', session, $event)" />
  </ul>
  <div v-else class="session-no-results">
    <p class="field-hint" role="status">{{ sessionText.noResults }}</p>
    <button class="ui-button action-button" type="button" data-session-reset @click="reset">{{ sessionText.reset }}</button>
  </div>
</template>
