<script setup lang="ts">
import { pages, settingsTabs } from '../resources/navigation.js';
import { usePreferencesStore } from '../stores/preferences.ts';
import AppearancePreferences from './AppearancePreferences.vue';
import SectionTabs from '../layout/SectionTabs.vue';
import ServerPreferences from './ServerPreferences.vue';
import ThemePreferences from './ThemePreferences.vue';

withDefaults(defineProps<{ returnLabel?: string }>(), { returnLabel: '' });
const emit = defineEmits<{ return: [] }>();
const preferences = usePreferencesStore();
const tabs = Object.values(settingsTabs);
const activeTab = defineModel<string>('tab', { default: settingsTabs.general.id });
</script>

<template>
  <section class="page appearance-page" aria-labelledby="settings-title">
    <div class="settings-header">
      <h1 id="settings-title" class="page-title">{{ pages.settings.label }}</h1>
      <SectionTabs v-model="activeTab" :tabs="tabs" id-prefix="settings" label="Раздел настроек" />
    </div>
    <div v-if="preferences.settings" v-show="activeTab === settingsTabs.general.id" id="settings-panel-general" class="settings-grid"
      role="tabpanel" aria-labelledby="settings-tab-general">
      <ThemePreferences :theme="preferences.settings.theme" @update:theme="preferences.setPreference('theme', $event)" />
      <AppearancePreferences :font-family="preferences.settings.fontFamily"
        :font-size="preferences.settings.fontSize" :palette="preferences.settings.palette"
        @update:font-family="preferences.setPreference('fontFamily', $event)"
        @update:font-size="preferences.setPreference('fontSize', $event)"
        @update:palette="preferences.setPreference('palette', $event)" />
    </div>
    <div v-show="activeTab === settingsTabs.server.id" id="settings-panel-server" role="tabpanel"
      aria-labelledby="settings-tab-server">
      <ServerPreferences :return-label="returnLabel" @return="emit('return')" />
    </div>
  </section>
</template>
