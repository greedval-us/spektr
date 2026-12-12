<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import AppSidebar from './AppSidebar.vue';
import type { PageId } from '../resources/navigation.ts';

const props = defineProps<{ page: PageId; collapsed: boolean }>();
const emit = defineEmits<{ navigate: [page: PageId]; 'update:collapsed': [value: boolean]; server: [] }>();
const content = useTemplateRef<HTMLElement>('content');
const menuLabel = computed(() => props.collapsed ? 'Развернуть меню' : 'Свернуть меню');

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
  <div class="app-layout" :class="{ 'sidebar-collapsed': collapsed }">
    <header class="toolbar">
      <button
        class="ui-button icon-button"
        type="button"
        aria-controls="app-sidebar"
        :aria-expanded="!collapsed"
        :aria-label="menuLabel"
        :title="menuLabel"
        @click="emit('update:collapsed', !collapsed)"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path class="sidebar-toggle-pane" d="M5.75 4.25H9.3v15.5H5.75A3.25 3.25 0 0 1 2.5 16.5v-9a3.25 3.25 0 0 1 3.25-3.25Z" />
          <rect x="2.5" y="4.25" width="19" height="15.5" rx="3.25" />
          <path d="M9.3 4.8v14.4M5.65 8.25h.5m-.5 3h.5" />
        </svg>
      </button>
      <div class="toolbar-brand" role="img" aria-label="Spektr">
        <svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="spektr-tile" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" class="brand-indigo" />
              <stop offset="1" class="brand-blue" />
            </linearGradient>
          </defs>
          <rect width="36" height="36" rx="9" fill="url(#spektr-tile)" />
          <rect class="brand-rim" x=".5" y=".5" width="35" height="35" rx="8.5" />
          <path class="brand-upper" d="m7 14.5 7-7h15.5l-6.3 6.3h-9L11.8 16z" />
          <path class="brand-fold" d="m7 14.5 8-1.3 14 8.3-8 1.3z" />
          <path class="brand-lower" d="m29 21.5-7 7H6.5l6.3-6.3h9l2.4-2.2z" />
        </svg>
        <span class="brand-name" aria-hidden="true">Spektr</span>
      </div>
    </header>
    <AppSidebar :page="page" :collapsed="collapsed" @navigate="navigate" @server="emit('server')" />
    <main ref="content" class="page-content" tabindex="-1">
      <slot />
    </main>
  </div>
</template>
