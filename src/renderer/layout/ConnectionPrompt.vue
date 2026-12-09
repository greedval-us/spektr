<script setup>
import { connectionText as text } from '../resources/settings.js';
defineProps({ access: { type: Object, required: true } });
defineEmits(['connect']);
</script>

<template>
  <div class="connection-prompt">
    <p class="field-hint" role="status">{{ access.restoreError || (access.approvalCode
      ? text.waitingForApproval + ' ' + access.approvalCode
      : access.ip ? text.connecting : text.disconnected) }}</p>
    <button id="open-connection" type="button" class="ui-button action-button"
      @click="$emit('connect')">{{ access.ip ? text.openSettings : text.chooseServer }}</button>
  </div>
</template>
