<script setup lang="ts">
import { computed, ref, watch, useTemplateRef } from 'vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import { matchesText } from '../../../resources/matches.js';
import { countQuery } from '../stores/tabUnread.ts';
import { useMatchesStore } from '../stores/matches.ts';
import { useBackgroundMatchPages } from '../useMatchPages.ts';
import MatchReadActions from './MatchReadActions.vue';

const store = useMatchesStore();
const badges = computed(() => store.tabs.map(tab => ({ tab, count: store.tabCount(tab.filters) })));
const editing = ref(false);
const name = ref('');
const editor = useTemplateRef<HTMLInputElement[]>('editor');
watch(editing, enabled => {
  if (enabled) editor.value?.[0]?.select();
}, { flush: 'post' });
useBackgroundMatchPages(store);

function rename() {
  if (name.value.trim()) store.active.title = name.value.trim();
  editing.value = false;
}
</script>

<template>
  <nav class="match-tabs" aria-label="Вкладки совпадений">
    <div v-for="{ tab, count } in badges" :key="tab.id" :class="{ selected: tab === store.active }">
      <input v-if="editing && tab === store.active" v-model="name" class="server-input" maxlength="40"
        aria-label="Название вкладки" ref="editor"
        @blur="rename" @keydown.enter.prevent="rename" @keydown.esc="editing = false" />
      <button v-else class="ui-button tab-name" :title="tab.title" :aria-pressed="tab === store.active"
        @click="store.select(tab.id)">{{ tab.title }}</button>
      <span v-if="badges.length > 1 || countQuery(tab.filters)" class="tab-unread" :class="{ muted: !count || count === '0' }"
        :title="matchesText.unreadCount(count ?? '—')"
        :aria-label="matchesText.unreadCount(count ?? '—')">{{ count ?? '—' }}</span>
      <button v-if="tab === store.active && !editing" class="ui-button" aria-label="Переименовать вкладку"
        title="Переименовать вкладку" @click="name = tab.title; editing = true"><ActionIcon name="edit" /></button>
      <button v-if="store.tabs.length > 1" class="ui-button" :aria-label="'Закрыть ' + tab.title"
        title="Закрыть вкладку" @click="store.close(tab.id)"><ActionIcon name="close" /></button>
    </div>
    <button class="ui-button action-button" aria-label="Новая вкладка" title="Новая вкладка с текущими настройками"
      @click="store.add"><ActionIcon name="add" /></button>
    <MatchReadActions :key="store.active.id" />
  </nav>
</template>

<style scoped>
nav, nav div { display: flex; align-items: center; gap: 4px; }
nav { flex-wrap: wrap; margin-bottom: 4px; border-bottom: 1px solid var(--line); padding-bottom: 8px; }
nav div { max-width: 100%; border-radius: var(--radius-control); color: var(--muted); }
.selected { background: var(--accent-soft); color: var(--accent); }
div button svg { width: 15px; height: 15px; }
div button { padding: 6px; color: inherit; }
div button:hover { background: var(--row-hover); }
.tab-name { display: block; max-width: 15rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tab-unread {
  padding: 1px 6px;
  border-radius: 10px;
  background: var(--accent);
  color: var(--on-accent);
  font-size: .85em;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.tab-unread.muted { background: var(--canvas); color: var(--muted); }
input { width: 12rem; min-width: 0; }
</style>
