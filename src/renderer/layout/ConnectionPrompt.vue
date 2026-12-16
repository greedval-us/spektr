<script setup lang="ts">
import type { Access } from '../api/types.ts';
import { connectionText as text } from '../resources/settings.js';
defineProps<{ access: Access }>();
defineEmits<{ connect: [] }>();
</script>

<template>
  <div class="connection-prompt server-empty">
    <svg class="connection-art" viewBox="0 0 300 156" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="plane" x2=".3" y2="1">
          <stop stop-color="#64d2ff"/><stop offset="1" stop-color="#0875ea"/>
        </linearGradient>
        <linearGradient id="server" x2=".5" y2="1">
          <stop stop-color="#adbeff"/><stop offset="1" stop-color="#6252d9"/>
        </linearGradient>
        <linearGradient id="glass" x2="0" y2="1">
          <stop stop-color="#fff"/><stop offset="1" stop-color="#d9e0ff"/>
        </linearGradient>
      </defs>
      <path d="M18 85Q38 26 91 63T150 69Q175 27 151 28C119 29 162 133 207 95T282 60"
        stroke="currentColor" stroke-opacity=".48" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="1 7"/>
      <g transform="rotate(-10 87 81)">
        <rect x="44" y="38" width="86" height="86" rx="24" fill="url(#plane)" />
        <rect x="45" y="39" width="84" height="84" rx="23" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
        <path d="M61 78 110 59Q115 57 114 63L105 103Q104 108 99 105L85 94 77 101 75 86 61 82Q56 80 61 78Z" fill="white"/>
        <path d="M75 86 105 67 82 91 77 101Z" fill="#9bd6ff"/>
        <path d="M77 101 82 91 85 94Z" fill="#68b7f8"/>
      </g>
      <g transform="rotate(9 214 82)">
        <rect x="175" y="43" width="78" height="78" rx="22" fill="url(#server)"/>
        <rect x="176" y="44" width="76" height="76" rx="21" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
        <rect x="189" y="62" width="50" height="18" rx="6" fill="url(#glass)"/>
        <rect x="189" y="85" width="50" height="18" rx="6" fill="url(#glass)"/>
        <path d="M197 71h10m-10 23h10" stroke="#817de3" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="230" cy="71" r="2.5" fill="#34bc92"/><circle cx="230" cy="94" r="2.5" fill="#34bc92"/>
      </g>
      <path d="M38 26v10m-5-5h10m209 93v12m-6-6h12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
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
