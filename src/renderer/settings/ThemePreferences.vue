<script setup>
import ThemePreview from './ThemePreview.vue';
import { THEMES } from '../../shared/config/preferences.js';
import { appearanceText } from '../resources/settings.js';

defineProps({
  theme: { type: String, required: true },
});

const emit = defineEmits(['update:theme']);
</script>

<template>
  <section class="surface-panel appearance-panel" aria-labelledby="theme-title">
    <ThemePreview :theme="theme" />
    <h2 id="theme-title" class="appearance-title">{{ appearanceText.theme }}</h2>
    <p id="theme-hint" class="field-hint appearance-hint">
      {{ appearanceText.systemThemeHint }}
    </p>
    <select
      id="theme-choice"
      class="ui-select compact-choice"
      aria-labelledby="theme-title"
      aria-describedby="theme-hint"
      :value="theme"
      @change="emit('update:theme', $event.target.value)"
    >
      <option v-for="option in THEMES" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <fieldset class="field-group" aria-labelledby="theme-title" aria-describedby="theme-hint">
      <div class="segmented-control">
        <label v-for="option in THEMES" :key="option.value" class="segment-option">
          <input
            class="segment-input"
            type="radio"
            name="theme"
            :value="option.value"
            :checked="theme === option.value"
            @change="emit('update:theme', option.value)"
          />
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.7" stroke-linecap="round"
            stroke-linejoin="round" aria-hidden="true">
            <template v-if="option.value === 'system'">
              <circle cx="12" cy="12" r="8.25" />
              <path d="M12 3.75a8.25 8.25 0 0 0 0 16.5Z" fill="currentColor" stroke="none" />
            </template>
            <template v-else-if="option.value === 'light'">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2.1M12 19.9V22M2 12h2.1M19.9 12H22M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5m0-14.2-1.5 1.5m-11.2 11.2-1.5 1.5" />
            </template>
            <path v-else d="M20.2 14.5A8.8 8.8 0 0 1 9.5 3.8a8.7 8.7 0 1 0 10.7 10.7Z" />
          </svg>
          <span>{{ option.label }}</span>
        </label>
      </div>
    </fieldset>
  </section>
</template>
