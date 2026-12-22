<script setup lang="ts">
import type { Settings } from '../api/types.ts';
import mark from '../assets/spektr.svg?no-inline';

defineProps<{ variant: Settings['visualStyle'] }>();
</script>

<template>
  <img v-if="variant === 'standard'" :src="mark" alt="" />
  <svg v-else viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <g v-if="variant === 'imperium'">
      <path d="M15 14 2 9l2 6 11 4M5 19l10 4M9 25l7 3M25 14l13-5-2 6-11 4m10 0-10 4m6 2-7 3" />
      <path d="m20 3 5 10-2 14-3 9-3-9-2-14Z" />
      <path d="m20 12 2 6-2 5-2-5Z" fill="currentColor" />
    </g>
    <g v-else-if="variant === 'witcher'">
      <path d="m4 5 11 7 5-4 5 4 11-7-4 12 4 6-7 1-9 13-9-13-7-1 4-6Z" />
      <path d="m10 16 7 4 3 10 3-10 7-4M14 27l6 3 6-3M20 9v8" />
    </g>
    <path v-else d="M36 6H12L3 15v9h20l-4 4H5l-3 6h24l11-11v-7H17l4-4h12Z" fill="currentColor" stroke="none" />
  </svg>
</template>
