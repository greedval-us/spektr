<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { destinations, type Destination } from '../resources/navigation.ts';
import { useConnectionStore } from '../stores/connection.ts';
import { usePreferencesStore } from '../stores/preferences.ts';
import DetailDialog from '../shared/DetailDialog.vue';
import SearchField from '../shared/SearchField.vue';
import { navigationIcons } from './navigationIcons.ts';

const emit = defineEmits<{ jump: [to: Destination] }>();
const preferences = usePreferencesStore();
const connection = useConnectionStore();
const icons = computed(() => navigationIcons[preferences.settings?.visualStyle ?? 'standard']);
const visible = ref(false);
const search = useTemplateRef('search');
const list = useTemplateRef('list');
const query = ref('');
const active = ref(0);
const results = computed(() => {
  const terms = query.value.trim().toLowerCase().split(/\s+/);
  return destinations(!!connection.access?.configured)
    .filter(item => terms.every(term => item.label.toLowerCase().includes(term)));
});
watch(results, () => {
  active.value = 0;
  list.value?.scrollTo({ top: 0 });
});

async function open() {
  query.value = '';
  active.value = 0;
  visible.value = true;
  await nextTick();
  search.value?.focus();
}
async function move(step: number) {
  const size = results.value.length;
  if (!size) return;
  active.value = (active.value + size + step) % size;
  await nextTick();
  list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' });
}
async function choose(index: number) {
  const to = results.value[index];
  if (!to) return;
  visible.value = false;
  await nextTick();
  emit('jump', to);
}
defineExpose({ open });
</script>

<template>
  <DetailDialog v-if="visible" v-model="visible" class="quick-dialog" title="Быстрый переход">
    <SearchField ref="search" v-model="query" role="combobox" autocomplete="off"
      aria-label="Найти раздел" placeholder="Найти раздел…" aria-controls="destinations" aria-expanded="true"
      :aria-activedescendant="results.length ? 'destination-' + active : undefined"
      @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="choose(active)" />
    <ul id="destinations" ref="list" role="listbox" aria-label="Разделы">
      <li v-for="(item, index) in results" :id="'destination-' + index" :key="item.label" role="option"
        :aria-selected="active === index" @pointermove="active = index" @mousedown.prevent @click="choose(index)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path :d="icons[item.page]" />
        </svg>
        {{ item.label }}
        <kbd v-if="active === index" aria-hidden="true">Enter</kbd>
      </li>
    </ul>
    <p v-if="!results.length" role="status" class="field-hint">Раздел не найден. Попробуйте другое название.</p>
  </DetailDialog>
</template>

<style scoped>
.quick-dialog {
  --top: clamp(12px, 50dvh - 17rem, 20dvh);
  width: min(30rem, 100vw - 24px);
  margin-block: var(--top) auto;
}
ul { max-height: calc(100dvh - var(--top) - 152px); overflow: auto; padding: 0; margin: 10px 0 0; }
li { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: var(--radius-control); cursor: pointer; }
li svg { flex: none; color: var(--muted); }
li[aria-selected="true"] { color: var(--accent); background: var(--accent-soft); }
li[aria-selected="true"] svg { color: inherit; }
kbd { margin-left: auto; }
</style>
