<script setup lang="ts">
import type { Settings } from '../api/types.ts';
import { VISUAL_STYLES } from '../../shared/config/preferences.js';
import StyleMark from '../shared/StyleMark.vue';

const selected = defineModel<Settings['visualStyle']>({ required: true });
</script>

<template>
  <div class="picker" role="radiogroup" aria-label="Стиль интерфейса">
    <label v-for="style in VISUAL_STYLES" :key="style.value" :data-style="style.value">
      <input v-model="selected" type="radio" name="visualStyle" class="visually-hidden-input" :value="style.value" />
      <StyleMark :variant="style.value" />
      {{ style.label }}
    </label>
  </div>
  <select id="visualStyle-choice" v-model="selected" class="ui-select" aria-label="Стиль интерфейса">
    <option v-for="style in VISUAL_STYLES" :key="style.value" :value="style.value">{{ style.label }}</option>
  </select>
</template>

<style scoped>
.picker { display: grid; grid-template-columns: 1fr 1.2fr 1fr 1fr; gap: 6px; }
label {
  position: relative; display: flex; align-items: center; justify-content: center; gap: 6px;
  padding: 8px 4px; border: 1px solid var(--line); border-radius: var(--radius-control);
  cursor: pointer; font-size: var(--type-control); font-weight: 600;
}
label:hover { background: var(--row-hover); }
label:has(:checked) { color: var(--accent); border-color: currentColor; background: var(--accent-soft); }
label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
svg, img { width: 24px; height: 24px; flex: none; }
[data-style="imperium"] svg { color: light-dark(#90591f, #efc277); }
[data-style="witcher"] svg { color: light-dark(#9c3434, #ee9584); }
[data-style="cyberpunk"] svg { color: light-dark(#007381, #51f2ef); }
select { display: none; width: 100%; }
@container typography (max-width: 39em) {
  .picker { display: none; }
  select { display: block; }
}
</style>
