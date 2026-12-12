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
    <span class="queue-page-number" aria-live="polite">{{ text.page(page) }}</span>
    <button type="button" class="ui-button target-page-button" v-bind="{ ['data-' + scope + '-page']: 'next' }"
      :aria-label="text.next" :title="text.next" :disabled="busy || !hasNext" @click="$emit('navigate', 'next')">
      <span class="disclosure-chevron" aria-hidden="true"></span>
    </button>
  </nav>
</template>
