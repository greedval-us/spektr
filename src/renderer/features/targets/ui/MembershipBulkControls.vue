<script setup lang="ts">
import { captureLimits } from '../../../../shared/config/capture.js';
import { captureText as text } from '../../../resources/capture.js';

defineProps<{ count: number }>();
defineEmits(['configure']);
</script>

<template>
  <div class="capture-actions">
    <span class="field-hint" role="status">
      {{ count >= captureLimits.maxChats ? text.limit(captureLimits.maxChats) : text.selected(count) }}
    </span>
    <button type="button" class="ui-button action-button action-primary" data-configure-selected
      :disabled="!count" @click="$emit('configure')">{{ text.configure }}</button>
  </div>
</template>
