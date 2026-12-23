<script setup lang="ts">
import ActionIcon from './ActionIcon.vue';

defineProps<{ label: string }>();
</script>

<template>
  <button type="button" class="ui-button tool-icon filter-reset" :title="label" :aria-label="label">
    <ActionIcon name="reset" />
  </button>
</template>
