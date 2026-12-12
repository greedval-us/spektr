<script setup lang="ts">
import type { Access } from '../api/types.ts';
import { connectionText as text } from '../resources/settings.js';
defineProps<{ access: Access }>();
defineEmits<{ connect: [] }>();
</script>

<template>
  <div class="connection-prompt server-empty">
    <svg class="connection-art" viewBox="0 0 270 146" fill="none" stroke-linecap="round" aria-hidden="true">
      <ellipse cx="135" cy="74" rx="124" ry="52" transform="rotate(-13 135 74)" stroke="currentColor"
        stroke-opacity=".28" stroke-dasharray="2 6" />
      <ellipse cx="135" cy="74" rx="103" ry="40" transform="rotate(15 135 74)" stroke="currentColor" stroke-opacity=".16" />
      <g fill="var(--surface)" stroke="currentColor" stroke-width="2">
        <circle cx="30" cy="107" r="4"/><circle cx="192" cy="21" r="3"/><circle cx="234" cy="101" r="4"/>
        <rect x="165" y="46" width="64" height="23" rx="6"/><rect x="165" y="77" width="64" height="23" rx="6"/>
        <path d="M176 57h10m-10 31h10m24-31h1m5 0h1m-7 31h1m5 0h1" stroke-width="3"/>
        <path d="M108 73h44" stroke-dasharray="3 6"/>
      </g>
      <g fill="currentColor">
        <circle cx="70" cy="73" r="34" opacity=".12"/><circle cx="70" cy="73" r="28"/>
        <path d="m50 72 37-15-8 32-12-9-6 5 1-10 17-12-21 10z" fill="var(--on-accent)" stroke-linejoin="round" stroke="var(--on-accent)"/>
      </g>
    </svg>
    <div class="connection-copy">
      <h2>{{ access.approvalCode ? text.approve : access.ip ? text.restore : text.start }}</h2>
      <p class="field-hint" role="status">{{ access.restoreError || (access.approvalCode
        ? text.waitingForApproval + ' ' + access.approvalCode
        : access.ip ? text.connecting : text.hint) }}</p>
    </div>
    <button id="open-connection" type="button" class="ui-button action-button action-primary"
      @click="$emit('connect')">{{ access.ip ? text.openSettings : text.chooseServer }}</button>
  </div>
</template>
