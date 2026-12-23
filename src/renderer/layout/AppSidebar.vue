<script setup lang="ts">
import { usePreferencesStore } from '../stores/preferences.ts';
import { navigationIcons } from './navigationIcons.ts';
import { computed } from 'vue';
import { useConnectionStore } from '../stores/connection.ts';
import { matchesText } from '../resources/matches.js';
import { pages, serverIndicator, settingsTabs, tabId, type PageId } from '../resources/navigation.ts';
import { useMatchesStore } from '../features/matches/stores/matches.ts';
import ActionIcon from '../shared/ActionIcon.vue';

const props = defineProps<{ page: PageId; collapsed: boolean }>();
const emit = defineEmits<{ navigate: [page: PageId]; server: []; quick: [] }>();
const preferences = usePreferencesStore();
const icons = computed(() => navigationIcons[preferences.settings?.visualStyle ?? 'standard']);
const connection = useConnectionStore();
const status = computed(() => {
  const state = connection.access;
  if (connection.accessError) return 'failed';
  if (state?.configured) return 'online';
  if (state?.approvalCode) return 'approval';
  if (state?.restoreError) return 'failed';
  return state?.ip || connection.restoring ? 'connecting' : 'offline';
});
const matches = useMatchesStore();
const unread = computed(() => matches.unreadCount && matches.unreadCount !== '0' ? matches.unreadCount : '');
const badge = computed(() => props.collapsed && unread.value.length > 2 ? '99+' : unread.value);
</script>

<template>
  <nav id="app-sidebar" class="app-sidebar" aria-label="Основная навигация">
    <div class="sidebar-content">
      <button type="button" class="ui-button quick-trigger" aria-label="Быстрый переход"
        aria-haspopup="dialog" aria-keyshortcuts="Control+k" title="Быстрый переход (Ctrl+K)" @click="emit('quick')">
        <ActionIcon name="search" />
        <template v-if="!collapsed"><span>Перейти</span><kbd>Ctrl K</kbd></template>
      </button>
      <div class="nav-items">
        <template v-for="item in pages" :key="item.id">
          <hr v-if="item.id === pages.groups.id" />
          <button
            :data-page="item.id"
            class="ui-button nav-button"
            type="button"
            :aria-label="item.label"
            :title="item.id === pages.matches.id && unread ? item.label + ' · ' + matchesText.unreadCount(unread) : item.label"
            :aria-description="item.id === pages.matches.id && unread ? matchesText.unreadCount(unread) : undefined"
            :aria-current="page === item.id ? 'page' : undefined"
            @click="emit('navigate', item.id)"
          >
            <svg class="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
              <path :d="icons[item.id]" />
            </svg>
            <span class="nav-label" aria-hidden="true">{{ item.label }}</span>
            <span v-if="item.id === pages.matches.id && unread" class="nav-unread-count"
              :class="{ 'nav-unread-long': !collapsed && unread.length > 3 }" aria-hidden="true">{{ badge }}</span>
          </button>
        </template>
      </div>
      <a :href="'#' + tabId(pages.settings.id, settingsTabs.server.id)" class="server-indicator" :data-connection="status"
        :aria-label="serverIndicator[status] + '. ' + serverIndicator.settings"
        :title="serverIndicator[status] + ' · ' + serverIndicator.settings" @click.prevent="emit('server')">
        <svg class="nav-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/>
          <path d="M7 7.5h1M7 16.5h1"/><circle cx="19" cy="18" r="4"/>
        </svg>
        <span v-if="!collapsed" class="server-summary">
          <strong>{{ serverIndicator[status] }}</strong>
          <span>{{ connection.access?.ip || serverIndicator.settings }}</span>
        </span>
      </a>
    </div>
  </nav>
</template>
