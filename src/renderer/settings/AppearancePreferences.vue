<script setup lang="ts">
import StylePicker from './StylePicker.vue';
import type { Settings } from '../api/types.ts';
import { FONT_FAMILIES, FONT_SIZES, PALETTES } from '../../shared/config/preferences.js';
import { appearanceText } from '../resources/settings.js';

const visualStyle = defineModel<Settings['visualStyle']>('visualStyle', { required: true });
const fontFamily = defineModel<Settings['fontFamily']>('fontFamily', { required: true });
const fontSize = defineModel<Settings['fontSize']>('fontSize', { required: true });
const paletteChoice = defineModel<Settings['palette']>('palette', { required: true });
</script>

<template>
  <section class="surface-panel text-preferences" :aria-label="appearanceText.title">
    <StylePicker v-model="visualStyle" />
    <div class="preference-list">
      <div class="preference-row">
        <label for="font-family" class="preference-label">{{ appearanceText.font }}</label>
        <select
          id="font-family"
          class="ui-select"
          v-model="fontFamily"
        >
          <option v-for="font in FONT_FAMILIES" :key="font.value" :value="font.value">
            {{ font.label }}
          </option>
        </select>
      </div>
      <div class="preference-row">
        <label for="font-size" class="preference-label">{{ appearanceText.fontSize }}</label>
        <select
          id="font-size"
          class="ui-select"
          v-model="fontSize"
        >
          <option v-for="size in FONT_SIZES" :key="size.value" :value="size.value">
            {{ size.label }}
          </option>
        </select>
      </div>
      <div v-if="visualStyle === 'standard'" class="preference-row palette-row">
        <span id="palette-label" class="preference-label">{{ appearanceText.palette }}</span>
        <select
          id="palette-choice"
          class="ui-select compact-choice"
          aria-labelledby="palette-label"
          v-model="paletteChoice"
        >
          <option v-for="palette in PALETTES" :key="palette.value" :value="palette.value">
            {{ palette.label }}
          </option>
        </select>
        <fieldset class="field-group" aria-labelledby="palette-label">
          <div class="palette-options">
            <label
              v-for="palette in PALETTES"
              :key="palette.value"
              class="palette-option"
              :data-swatch="palette.value"
            >
              <input
                type="radio"
                name="palette"
                class="visually-hidden-input"
                :value="palette.value"
                v-model="paletteChoice"
              />
              <span class="palette-color" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="m3.5 8.1 2.9 2.8 6.1-6.1" stroke="currentColor" stroke-width="2"
                    stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              <span>{{ palette.label }}</span>
            </label>
          </div>
        </fieldset>
      </div>
    </div>
  </section>
</template>
