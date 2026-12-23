<script setup lang="ts" generic="Id extends string">
import { tabId, panelId } from '../resources/navigation.ts';

const props = defineProps<{
  tabs: readonly { id: Id; label: string; short?: string }[];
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
      :aria-label="tab.label" :title="tab.short ? tab.label : undefined" @click="active = tab.id">
      <span>{{ tab.label }}</span><span v-if="tab.short" class="short">{{ tab.short }}</span>
    </button>
  </div>
</template>

<style scoped>
.section-tabs {
  display: flex;
  flex-wrap: wrap;
  max-inline-size: 100%;
  padding: 3px;
  border-radius: 11px;
  background: var(--segment);
  box-shadow: inset 0 1px 2px #00000008;
}
.section-tabs button {
  min-block-size: 28px;
  min-inline-size: 0;
  padding: 3px 9px;
  border-radius: 8px;
  color: var(--muted);
  font-size: var(--type-control);
  font-weight: 550;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.section-tabs [aria-selected='true'],
.section-tabs [aria-selected='true']:enabled:hover {
  color: var(--text);
  background: var(--selected);
  box-shadow: var(--shadow-control);
}
.short { display: none; }
@media (max-width: 600px) {
  .section-tabs button:has(.short) span:first-child { display: none; }
  .short { display: inline; }
  .section-tabs button { flex: auto; padding-inline: 6px; }
  .section-tabs:has(.short) button { padding-inline: 3px; }
}
@container settings (width < 12em) {
  .section-tabs button { font-size: calc(var(--type-control) * .82); letter-spacing: -.02em; padding-inline: 2px; }
}
</style>
