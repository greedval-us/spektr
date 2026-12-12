<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import type { Session } from '../../../api/types.ts';
import type { SessionDialogKind } from '../useSessionDialogs.ts';
import { sessionText } from '../../../resources/sessions.js';
import SessionRow from './SessionRow.vue';

const props = defineProps<{ sessions: readonly Session[]; busy: boolean }>();
const emit = defineEmits<{
  dialog: [kind: SessionDialogKind, session: Session, button: HTMLButtonElement];
  connect: [name: string];
  participation: [session: Session, enabled: boolean];
}>();

const search = ref('');
const searchBox = useTemplateRef<HTMLInputElement>('searchBox');
const filter = ref<keyof typeof sessionText.filters>('all');
const counts = computed(() => {
  const all = props.sessions.length;
  const active = props.sessions.reduce((total, row) => total + Number(row.connected), 0);
  return { all, active, inactive: all - active };
});
const visible = computed(() => {
  const query = search.value.trim().toLowerCase();
  const status = filter.value;
  if (!query && status === 'all') return props.sessions;
  return props.sessions.filter(row =>
    (status === 'all' || row.connected === (status === 'active')) &&
    (!query || row.accountName.toLowerCase().includes(query)));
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
    <label class="session-search">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"
        aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" stroke-linecap="round" /></svg>
      <input ref="searchBox" v-model="search" type="search" class="server-input" data-session-search
        :placeholder="sessionText.search" :aria-label="sessionText.search" autocomplete="off" />
    </label>
  </div>
  <ul v-if="visible.length" class="session-list" :aria-label="sessionText.list">
    <SessionRow v-for="session in visible" :key="session.accountName" :session="session" :busy="busy"
      @dialog="(kind, trigger) => emit('dialog', kind, session, trigger)"
      @connect="emit('connect', session.accountName)" @participation="emit('participation', session, $event)" />
  </ul>
  <div v-else class="session-no-results">
    <p class="field-hint" role="status">{{ sessionText.noResults }}</p>
    <button class="ui-button action-button" type="button" data-session-reset @click="reset">{{ sessionText.reset }}</button>
  </div>
</template>
