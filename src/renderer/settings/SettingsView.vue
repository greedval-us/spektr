<script setup>
import AppearancePreferences from './AppearancePreferences.vue';
import DatabasePreferences from './DatabasePreferences.vue';
import ThemePreferences from './ThemePreferences.vue';

defineProps({ settings: { type: Object, required: true } });
const emit = defineEmits(['change']);
</script>

<template>
  <section class="page appearance-page" aria-labelledby="settings-title">
    <h1 id="settings-title" class="page-title">Настройки</h1>
    <div class="settings-grid">
      <ThemePreferences :theme="settings.theme" @update:theme="emit('change', 'theme', $event)" />
      <AppearancePreferences :settings="settings" @change="(key, value) => emit('change', key, value)" />
      <DatabasePreferences />
    </div>
  </section>
</template>
