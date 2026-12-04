<script setup>
import { defineAsyncComponent, ref } from 'vue';
import ApplicationLayout from './layout/ApplicationLayout.vue';
import SettingsView from './settings/SettingsView.vue';
import { useSettings } from './settings/useSettings.js';

const WorkspaceView = defineAsyncComponent(() => import('./workspace/WorkspaceView.vue'));
const page = ref('settings');
const { settings, setPreference, error } = useSettings();
</script>

<template>
  <ApplicationLayout
    v-if="settings"
    :page="page"
    :collapsed="settings.hidden"
    @navigate="page = $event"
    @update:collapsed="setPreference('hidden', $event)"
  >
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <div :key="page" class="page-scene">
      <SettingsView
        v-if="page === 'settings'"
        :settings="settings"
        @change="setPreference"
      />
      <WorkspaceView v-else />
    </div>
  </ApplicationLayout>
</template>
