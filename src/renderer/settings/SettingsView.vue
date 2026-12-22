<script setup lang="ts">
import { pages, settingsTabs, tabId, panelId, type SettingsTab } from '../resources/navigation.ts';
import { usePreferencesStore } from '../stores/preferences.ts';
import UpdatePreferences from './UpdatePreferences.vue';
import StartupPreferences from './StartupPreferences.vue';
import PriorityPreferences from './PriorityPreferences.vue';
import AppearancePreferences from './AppearancePreferences.vue';
import SectionTabs from '../layout/SectionTabs.vue';
import ServerPreferences from './ServerPreferences.vue';
import ThemePreferences from './ThemePreferences.vue';

withDefaults(defineProps<{ returnLabel?: string }>(), { returnLabel: '' });
const emit = defineEmits<{ return: [] }>();
const preferences = usePreferencesStore();
const tabs = Object.values(settingsTabs);
const activeTab = defineModel<SettingsTab>('tab', { default: settingsTabs.general.id });
</script>

<template>
  <section class="page appearance-page" aria-labelledby="settings-title">
    <div class="page-header">
      <h1 id="settings-title" class="page-title">{{ pages.settings.label }}</h1>
      <SectionTabs v-model="activeTab" :tabs="tabs" :id-prefix="pages.settings.id" label="Раздел настроек" />
    </div>
    <div v-if="preferences.settings" v-show="activeTab === settingsTabs.general.id"
      :id="panelId(pages.settings.id, settingsTabs.general.id)" class="settings-grid"
      role="tabpanel" :aria-labelledby="tabId(pages.settings.id, settingsTabs.general.id)">
      <ThemePreferences :theme="preferences.settings.theme" @update:theme="preferences.setPreference('theme', $event)" />
      <AppearancePreferences :visual-style="preferences.settings.visualStyle"
        @update:visual-style="preferences.setPreference('visualStyle', $event)"
        :font-family="preferences.settings.fontFamily"
        :font-size="preferences.settings.fontSize" :palette="preferences.settings.palette"
        @update:font-family="preferences.setPreference('fontFamily', $event)"
        @update:font-size="preferences.setPreference('fontSize', $event)"
        @update:palette="preferences.setPreference('palette', $event)" />
      <PriorityPreferences />
    </div>
    <div v-show="activeTab === settingsTabs.server.id" :id="panelId(pages.settings.id, settingsTabs.server.id)" role="tabpanel"
      :aria-labelledby="tabId(pages.settings.id, settingsTabs.server.id)">
      <ServerPreferences :return-label="returnLabel" @return="emit('return')" />
    </div>
    <div v-show="activeTab === settingsTabs.startup.id" :id="panelId(pages.settings.id, settingsTabs.startup.id)"
      class="settings-grid" role="tabpanel" :aria-labelledby="tabId(pages.settings.id, settingsTabs.startup.id)">
      <StartupPreferences v-if="activeTab === settingsTabs.startup.id" />
      <UpdatePreferences />
    </div>
  </section>
</template>
