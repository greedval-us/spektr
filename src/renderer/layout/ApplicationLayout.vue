<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, useTemplateRef, watch } from 'vue';
import StyleMark from '../shared/StyleMark.vue';
import { usePreferencesStore } from '../stores/preferences.ts';
import AppSidebar from './AppSidebar.vue';
import type { Destination, PageId } from '../resources/navigation.ts';
import QuickNavigation from './QuickNavigation.vue';

const preferences = usePreferencesStore();
const props = defineProps<{ page: PageId; collapsed: boolean }>();
const emit = defineEmits<{ navigate: [page: PageId]; jump: [to: Destination]; 'update:collapsed': [value: boolean]; server: [] }>();
const content = useTemplateRef<HTMLElement>('content');
const quick = useTemplateRef('quick');
function shortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || !event.ctrlKey || event.altKey || event.shiftKey) return;
  const modal = document.activeElement?.closest('dialog:modal') ?? document.querySelector('dialog:modal');
  if (event.code === 'KeyK' && !modal) {
    event.preventDefault();
    quick.value?.open();
  } else if (event.code === 'KeyF') {
    const scope = modal ?? content.value;
    if (!scope) return;
    const inputs = scope.querySelectorAll<HTMLInputElement>('input[type=search]:enabled');
    const input = Array.from(inputs).find(field => field.closest('dialog') === modal && field.checkVisibility());
    if (!input) return;
    event.preventDefault();
    input.focus();
    input.select();
  }
}
window.addEventListener('keydown', shortcut);
onScopeDispose(() => window.removeEventListener('keydown', shortcut));
// Keep the user's desktop preference independent of temporary resizing.
const viewport = window.matchMedia('(max-width: 640px)');
const narrow = ref(viewport.matches);
const compact = ref(true);
function updateViewport() {
  narrow.value = viewport.matches;
  compact.value = true;
}
viewport.addEventListener('change', updateViewport);
onScopeDispose(() => viewport.removeEventListener('change', updateViewport));

const rail = computed(() => narrow.value ? compact.value : props.collapsed);
function toggleSidebar() {
  if (narrow.value) compact.value = !compact.value;
  else emit('update:collapsed', !props.collapsed);
}
const menuLabel = computed(() => rail.value ? 'Развернуть меню' : 'Свернуть меню');

watch(() => props.page, async () => {
  await nextTick();
  content.value?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  if (!content.value?.contains(document.activeElement)) content.value?.focus({ preventScroll: true });
});

function navigate(page: PageId) {
  if (page === props.page) content.value?.focus({ preventScroll: true });
  emit('navigate', page);
}
</script>

<template>
  <div class="app-layout" :class="{ 'sidebar-collapsed': rail }">
    <header class="toolbar">
      <button
        class="ui-button icon-button"
        type="button"
        aria-controls="app-sidebar"
        :aria-expanded="!rail"
        :aria-label="menuLabel"
        :title="menuLabel"
        @click="toggleSidebar"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path class="sidebar-toggle-pane" d="M5.75 4.25H9.3v15.5H5.75A3.25 3.25 0 0 1 2.5 16.5v-9a3.25 3.25 0 0 1 3.25-3.25Z" />
          <rect x="2.5" y="4.25" width="19" height="15.5" rx="3.25" />
          <path d="M9.3 4.8v14.4M5.65 8.25h.5m-.5 3h.5" />
        </svg>
      </button>
      <div class="toolbar-brand" role="img" aria-label="Spektr">
        <StyleMark class="brand-mark" :variant="preferences.settings?.visualStyle ?? 'standard'" />
        <span class="brand-name" aria-hidden="true">Spektr</span>
      </div>
    </header>
    <AppSidebar :page="page" :collapsed="rail" @navigate="navigate" @server="emit('server')" @quick="quick?.open()" />
    <QuickNavigation ref="quick" @jump="emit('jump', $event)" />
    <main ref="content" class="page-content" tabindex="-1">
      <slot />
    </main>
  </div>
</template>
