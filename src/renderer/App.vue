<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';
import ApplicationLayout from './layout/ApplicationLayout.vue';
import { groupTabs, pages, settingsTabs, type Destination, type GroupTab, type PageId, type SettingsTab } from './resources/navigation.ts';
import { connectionText } from './resources/settings.js';
import SettingsView from './settings/SettingsView.vue';
import { useConnectionStore } from './stores/connection.ts';
import { useMatchesStore } from './features/matches/stores/matches.ts';
import { usePreferencesStore } from './stores/preferences.ts';
import ActivityNotice from './features/monitoring/ui/ActivityNotice.vue';
import MonitoringView from './features/monitoring/ui/MonitoringView.vue';
import GroupsView from './features/targets/ui/GroupsView.vue';
import MatchesView from './features/matches/ui/MatchesView.vue';
import RulesView from './features/rules/ui/RulesView.vue';
import SessionsView from './features/sessions/ui/SessionsView.vue';
import { createPagePolling } from './shared/pagePolling.ts';
import { workspacePolling } from './config/workspace.js';
import { useWorkspaceScope } from './useWorkspaceScope.ts';

const preferences = usePreferencesStore();
const connection = useConnectionStore();
const matches = useMatchesStore();
const workspaceKey = useWorkspaceScope(() => connection.access);
watch([workspaceKey, () => connection.access?.configured], ([, configured], _, onCleanup) => {
  if (!configured) return;
  onCleanup(matches.startTabCounts());
  const polling = createPagePolling(matches.refreshCounts, () => {}, workspacePolling.unreadIntervalMs);
  onCleanup(polling.stop);
  void polling.refresh();
}, { immediate: true, flush: 'sync' });
const page = ref<PageId>(pages.sessions.id);
const settingsTab = ref<SettingsTab>(settingsTabs.general.id);
const groupsTab = ref<GroupTab>(groupTabs.queue.id);
const returnTo = ref<{ page: PageId; createSession: boolean } | null>(null);
const pendingLogin = ref(false);
const returnLabel = computed(() => {
  const source = Object.values(pages).find(item => item.id === returnTo.value?.page);
  return source && 'returnLabel' in source ? source.returnLabel : pages.sessions.returnLabel;
});

function navigate(destination: PageId) {
  if (page.value === destination) return;
  returnTo.value = null;
  pendingLogin.value = false;
  page.value = destination;
  void connection.refresh();
}

function showServer() {
  navigate(pages.settings.id);
  settingsTab.value = settingsTabs.server.id;
}

function jump(to: Destination) {
  navigate(to.page);
  if (to.page === pages.groups.id && to.tab) groupsTab.value = to.tab;
  if (to.page === pages.settings.id && to.tab) settingsTab.value = to.tab;
}

function openConnection(createSession = false) {
  returnTo.value = { page: page.value, createSession };
  settingsTab.value = settingsTabs.server.id;
  page.value = pages.settings.id;
}

function returnFromSettings() {
  const destination = returnTo.value;
  returnTo.value = null;
  pendingLogin.value = destination?.createSession ?? false;
  page.value = destination?.page ?? pages.sessions.id;
}

watch(() => connection.access, state => {
  if (state?.configured && returnTo.value && page.value === pages.settings.id && settingsTab.value === settingsTabs.server.id) {
    returnFromSettings();
  }
});

watchEffect(() => {
  if (!preferences.settings) return;
  const { theme, fontFamily, fontSize, palette, visualStyle } = preferences.settings;
  Object.assign(document.documentElement.dataset, { theme, fontFamily, fontSize, palette, visualStyle });
});
onMounted(() => Promise.all([preferences.load(), connection.start()]));
onBeforeUnmount(connection.stop);
</script>

<template>
  <ApplicationLayout v-if="preferences.settings" :page="page" :collapsed="preferences.settings.hidden"
    @navigate="navigate" @jump="jump" @server="showServer" @update:collapsed="preferences.setPreference('hidden', $event)">
    <p v-if="preferences.error" class="settings-error" role="alert">{{ preferences.error }}</p>
    <div v-if="connection.accessError" class="settings-error" role="alert">{{ connection.accessError }}
      <button class="ui-button action-button" type="button" @click="connection.restore()">{{ connectionText.retry }}</button>
    </div>
    <p v-if="connection.access?.configured && connection.access.restoreError" class="settings-error" role="status">{{ connection.access.restoreError }}</p>
    <ActivityNotice v-if="connection.access?.configured" :key="workspaceKey" @open="navigate(pages.monitoring.id)" />
    <div :key="page === pages.settings.id ? page : page + workspaceKey" class="page-scene">
      <SettingsView v-if="page === pages.settings.id" v-model:tab="settingsTab"
        :return-label="returnLabel" @return="returnFromSettings" />
      <MonitoringView v-else-if="page === pages.monitoring.id" :access="connection.access" :restoring="connection.restoring"
        @open-connection="openConnection()" />
      <GroupsView v-else-if="page === pages.groups.id" v-model:tab="groupsTab" :access="connection.access" :restoring="connection.restoring"
        @open-connection="openConnection()" @open-sessions="navigate(pages.sessions.id)" />
      <RulesView v-else-if="page === pages.rules.id" :access="connection.access" :restoring="connection.restoring"
        @open-connection="openConnection()" />
      <MatchesView v-else-if="page === pages.matches.id" :access="connection.access" :restoring="connection.restoring"
        @open-connection="openConnection()" />
      <SessionsView v-else-if="page === pages.sessions.id" :access="connection.access" :restoring="connection.restoring" :pending-login="pendingLogin"
        @open-connection="openConnection" @login-opened="pendingLogin = false" />
    </div>
  </ApplicationLayout>
</template>
