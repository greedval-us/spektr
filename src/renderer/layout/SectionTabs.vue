<script setup lang="ts" generic="Id extends string">
import { tabId, panelId } from '../resources/navigation.ts';

const props = defineProps<{
  tabs: readonly { id: Id; label: string }[];
  idPrefix: string;
  label: string;
}>();
const active = defineModel<NoInfer<Id>>({ required: true });

function moveFocus(event: KeyboardEvent) {
  const ids = props.tabs.map(tab => tab.id);
  const index = ids.indexOf(active.value);
  let target: Id | undefined;
  switch (event.key) {
    case 'Home': target = ids[0]; break;
    case 'End': target = ids.at(-1); break;
    case 'ArrowLeft': target = ids[(index + ids.length - 1) % ids.length]; break;
    case 'ArrowRight': target = ids[(index + 1) % ids.length]; break;
    default: return;
  }
  if (!target) return;
  event.preventDefault();
  active.value = target;
  document.getElementById(tabId(props.idPrefix, target))?.focus();
}
</script>

<template>
  <div class="section-tabs" role="tablist" :aria-label="label" @keydown="moveFocus">
    <button v-for="tab in tabs" :id="tabId(idPrefix, tab.id)" :key="tab.id" type="button"
      class="ui-button" role="tab" :aria-controls="panelId(idPrefix, tab.id)"
      :aria-selected="active === tab.id" :tabindex="active === tab.id ? 0 : -1"
      @click="active = tab.id">{{ tab.label }}</button>
  </div>
</template>

<style scoped>
.section-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  max-inline-size: 100%;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface);
}
.section-tabs button {
  min-block-size: 28px;
  min-inline-size: 0;
  padding: 2px 9px;
  border-radius: 6px;
  color: var(--muted);
  font-size: var(--type-control);
  font-weight: 550;
  white-space: normal;
}
.section-tabs [aria-selected='true'],
.section-tabs [aria-selected='true']:enabled:hover { color: var(--accent); background: var(--accent-soft); }
</style>
