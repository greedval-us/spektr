<script setup>
import { pages } from '../resources/navigation.js';

defineProps({
  page: { type: String, required: true },
});
const emit = defineEmits(['navigate']);

</script>

<template>
  <nav id="app-sidebar" class="app-sidebar" aria-label="Основная навигация">
    <div class="sidebar-content">
      <div class="nav-items">
        <button
          v-for="item in pages"
          :key="item.id"
          class="ui-button nav-button"
          type="button"
          :aria-label="item.label"
          :title="item.label"
          :aria-current="page === item.id ? 'page' : undefined"
          @click="emit('navigate', item.id)"
        >
          <svg class="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <g v-if="item.id === pages.sessions.id">
              <circle cx="9" cy="8" r="3" />
              <path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4.6V20" />
            </g>
            <g v-else-if="item.id === pages.groups.id">
              <path d="M8 4h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3l-4 3v-3H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
              <path d="M3 9v7a3 3 0 0 0 3 3h1v2l3-2m0-11h7m-7 3h5" />
            </g>
            <g v-else>
              <path d="m10.5 3-1 2.35-2.35 1.36-2.53-.3-1.5 2.6 1.55 2.04v2.1L3.12 15.2l1.5 2.6 2.53-.3 2.35 1.36 1 2.14h3l1-2.14 2.35-1.36 2.53.3 1.5-2.6-1.55-2.05v-2.1l1.55-2.04-1.5-2.6-2.53.3-2.35-1.36L13.5 3z" />
              <circle cx="12" cy="12" r="3.3" />
            </g>
          </svg>
          <span class="nav-label" aria-hidden="true">{{ item.label }}</span>
        </button>
      </div>
    </div>
  </nav>
</template>
