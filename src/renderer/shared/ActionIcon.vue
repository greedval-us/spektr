<script setup lang="ts">
import { usePreferencesStore } from '../stores/preferences.ts';
import { actionIcon, type ActionName } from './actionIcons.ts';

defineProps<{ name: ActionName }>();
const preferences = usePreferencesStore();
</script>

<template>
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path :d="actionIcon(name, preferences.settings?.visualStyle ?? 'standard')" />
  </svg>
</template>
