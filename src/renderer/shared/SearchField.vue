<script setup lang="ts">
import { useTemplateRef } from 'vue';
import ActionIcon from './ActionIcon.vue';

defineOptions({ inheritAttrs: false });
defineProps<{ placeholder: string }>();
const query = defineModel<string>({ required: true });
const input = useTemplateRef('input');
function clear(event?: KeyboardEvent) {
  const field = input.value;
  if (!query.value || !field || field.matches(':disabled, [readonly]') || event?.isComposing) return;
  event?.preventDefault();
  event?.stopPropagation();
  query.value = '';
  field.focus();
}
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <div class="search-field">
    <ActionIcon name="search" />
    <input ref="input" v-model="query" class="server-input" type="search" :placeholder="placeholder"
      :title="placeholder" aria-keyshortcuts="Control+f" v-bind="$attrs" @keydown.esc="clear" />
    <span aria-hidden="true">Поиск</span>
    <button v-if="query" type="button" class="ui-button clear-search" title="Очистить поиск (Esc)"
      aria-label="Очистить поиск" aria-keyshortcuts="Escape" @click="clear()">
      <ActionIcon name="close" />
    </button>
    <kbd v-else aria-hidden="true">Ctrl F</kbd>
  </div>
</template>

<style scoped>
.search-field { position: relative; min-width: 0; container: search / inline-size; }
.search-field > :is(svg, kbd, span, button) { position: absolute; top: 50%; transform: translateY(-50%); color: var(--muted); }
.search-field > :is(svg, kbd, span) { pointer-events: none; }
.search-field > svg { left: 9px; width: 16px; height: 16px; }
.search-field:focus-within > svg, .search-field:has(button) > svg { color: var(--accent); }
.clear-search { right: 3px; width: 24px; height: 24px; padding: 0; }
.clear-search:focus-visible { outline-offset: -1px; }
.clear-search svg { width: 15px; height: 15px; }
kbd { right: 6px; font-size: calc(var(--type-control) * .82); }
.search-field input { width: 100%; min-width: 0; padding-inline-start: 32px; }
input::-webkit-search-cancel-button { display: none; }
.search-field input:not(:placeholder-shown) { padding-inline-end: 30px; border-color: var(--accent); }
input:is(:disabled, [readonly]) ~ button, input:focus ~ kbd, span { display: none; }
@container search (width < 27em) {
  kbd { display: none; }
}
@container search (width >= 27em) {
  input:placeholder-shown:not(:focus) { padding-inline-end: 4.5em; }
}
@container search (width < 21em) {
  input::placeholder { color: transparent; }
  input:placeholder-shown + span { display: block; left: 32px; font-size: var(--type-control); }
}
@container search (width < 5.5em) {
  .search-field > svg { display: none; }
  input:placeholder-shown + span { left: 6px; }
  .search-field input { padding-inline-start: 5px; }
}
</style>
