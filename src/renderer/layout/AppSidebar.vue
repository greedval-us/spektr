<script setup>
defineProps({
  page: { type: String, required: true },
});
const emit = defineEmits(['navigate']);

const pages = [
  { id: 'workspace', label: 'Рабочая область' },
  { id: 'settings', label: 'Настройки' },
];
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
            <g v-if="item.id === 'workspace'">
              <rect x="3.25" y="3.75" width="6.5" height="16.5" rx="1.7" />
              <rect x="13.25" y="3.75" width="7.5" height="6.5" rx="1.7" />
              <rect x="13.25" y="13.75" width="7.5" height="6.5" rx="1.7" />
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
