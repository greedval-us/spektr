<script setup lang="ts">
import { computed } from 'vue';
import { useConnectionStore } from '../stores/connection.ts';
import { matchesText } from '../resources/matches.js';
import { pages, serverIndicator, settingsTabs, tabId, type PageId } from '../resources/navigation.ts';
import { useMatchesStore } from '../features/matches/stores/matches.ts';

const props = defineProps<{ page: PageId; collapsed: boolean }>();
const emit = defineEmits<{ navigate: [page: PageId]; server: [] }>();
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
      <div class="nav-items">
        <button
          v-for="item in pages"
          :key="item.id"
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
            <g v-if="item.id === pages.sessions.id">
              <circle cx="9" cy="8" r="3" />
              <path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4.6V20" />
            </g>
            <g v-else-if="item.id === pages.monitoring.id">
              <path d="M2 12h5l3-8 4 16 3-8h5" />
            </g>
            <g v-else-if="item.id === pages.groups.id">
              <path d="M8 4h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3l-4 3v-3H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
              <path d="M3 9v7a3 3 0 0 0 3 3h1v2l3-2m0-11h7m-7 3h5" />
            </g>
            <g v-else-if="item.id === pages.rules.id">
              <path d="M5 4h13a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-1 13a2 2 0 0 1 2-2h14M8 8h8m-8 3h5" />
            </g>
            <g v-else-if="item.id === pages.matches.id">
              <circle cx="10" cy="10" r="6.5" />
              <path d="m15 15 5.5 5.5M7 10l2 2 4-4" />
            </g>
            <g v-else>
              <path d="m10.5 3-1 2.35-2.35 1.36-2.53-.3-1.5 2.6 1.55 2.04v2.1L3.12 15.2l1.5 2.6 2.53-.3 2.35 1.36 1 2.14h3l1-2.14 2.35-1.36 2.53.3 1.5-2.6-1.55-2.05v-2.1l1.55-2.04-1.5-2.6-2.53.3-2.35-1.36L13.5 3z" />
              <circle cx="12" cy="12" r="3.3" />
            </g>
          </svg>
          <span class="nav-label" aria-hidden="true">{{ item.label }}</span>
          <span v-if="item.id === pages.matches.id && unread" class="nav-unread-count"
            :class="{ 'nav-unread-long': !collapsed && unread.length > 3 }" aria-hidden="true">{{ badge }}</span>
        </button>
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
