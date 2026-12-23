<script setup lang="ts">
import type { PageDirection } from './cursorPagination.ts';
import { queueText as text } from '../resources/targets.js';

defineProps<{ page: number; hasNext: boolean; busy?: boolean; label: string; scope: string }>();
defineEmits<{ navigate: [direction: Exclude<PageDirection, 'current'>] }>();
</script>

<template>
  <nav v-if="page > 1 || hasNext" class="queue-pages" :aria-label="label">
    <button type="button" class="ui-button target-page-button" v-bind="{ ['data-' + scope + '-page']: 'previous' }"
      :aria-label="text.previous" :title="text.previous" :disabled="busy || page === 1" @click="$emit('navigate', 'previous')">
      <span class="disclosure-chevron page-previous" aria-hidden="true"></span>
    </button>
    <span class="queue-page-number" aria-live="polite" :title="text.page(page)">
      <span class="page-label">{{ text.page(page) }}</span><span class="page-index" aria-hidden="true">{{ page }}</span>
    </span>
    <button type="button" class="ui-button target-page-button" v-bind="{ ['data-' + scope + '-page']: 'next' }"
      :aria-label="text.next" :title="text.next" :disabled="busy || !hasNext" @click="$emit('navigate', 'next')">
      <span class="disclosure-chevron" aria-hidden="true"></span>
    </button>
  </nav>
</template>

<style scoped>
.page-index { display: none; }
@container telegram-panel (max-width: 32em) {
  .queue-page-number { position: relative; }
  .page-label { position: absolute; inset: 0 auto auto 0; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .page-index { display: block; min-inline-size: 1.3em; text-align: center; color: var(--accent); font-weight: 600; }
  .target-page-button { inline-size: 26px; }
}
</style>
