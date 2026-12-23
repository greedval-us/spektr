<script setup lang="ts">
import { navigateRows } from '../../../shared/rowNavigation.ts';
import { readingLabel } from '../../../resources/sessionHealth.ts';
import { computed } from 'vue';
import { membershipKinds } from '../../../../shared/config/capture.js';
import { captureText } from '../../../resources/capture.js';
import { formatSyncedAt, membershipSyncMessage, membershipText } from '../../../resources/sessions.js';

import type { MembershipPage, Membership } from '../../../api/types.ts';

const props = defineProps<{
  page: MembershipPage; label: string; chosen: Set<string>; selecting: boolean; full: boolean; filtered: boolean;
}>();
defineEmits<{ open: [chat: Membership, trigger: EventTarget | null]; reset: [] }>();
const syncMessage = computed(() => membershipSyncMessage(props.page));
const syncedTime = computed(() => formatSyncedAt(props.page.syncedAt));
</script>

<template>
  <p v-if="page.syncedAt && !page.snapshotUserId" class="field-hint">{{ captureText.outdated }}</p>
  <div :data-membership-sync-state="page.syncState">
    <p v-if="syncMessage" class="field-hint" role="status">{{ syncMessage }}</p>
    <p v-if="syncedTime" class="field-hint">{{ membershipText.updated }} <time :datetime="page.syncedAt">{{ syncedTime }}</time></p>
  </div>
  <ul v-if="page.memberships.length" class="membership-list" @keydown="navigateRows" :aria-label="label">
    <li v-for="chat in page.memberships" :key="chat.chatId" :data-session-target-id="chat.chatId">
      <button type="button" class="ui-button membership-open" data-row-action="primary" :data-membership-open="chat.chatId"
        :aria-pressed="selecting ? chosen.has(chat.chatId) : undefined" :disabled="selecting && full && !chosen.has(chat.chatId)"
        @click="$emit('open', chat, $event.currentTarget)">
        <span v-if="selecting" class="chat-check" aria-hidden="true">{{ chosen.has(chat.chatId) ? '✓' : '' }}</span>
        <span class="membership-name">
          <strong :title="chat.title">{{ chat.title }}</strong>
          <span v-if="!chat.paused && readingLabel(chat.readingState)" class="field-hint">{{ readingLabel(chat.readingState) }}</span>
          <span class="field-hint membership-handle" :title="chat.username ? '@' + chat.username : undefined">{{ chat.kind === membershipKinds.channel ? membershipText.channel : membershipText.group }}<template v-if="chat.username"> · @{{ chat.username }}</template></span>
        </span>
        <span v-if="chat.paused || chat.scenarioName" class="capture-badge" :title="chat.paused ? captureText.paused : chat.scenarioName" :class="{ paused: chat.paused }">
          {{ chat.paused ? captureText.paused : chat.scenarioName }}
        </span>
        <span v-if="!selecting" class="disclosure-chevron" aria-hidden="true"></span>
      </button>
    </li>
  </ul>
  <p v-else-if="page.syncedAt" class="field-hint" role="status">
    <template v-if="filtered">
      {{ captureText.noResults }}
      <button type="button" class="ui-button action-button" @click="$emit('reset')">{{ captureText.reset }}</button>
    </template>
    <template v-else>{{ membershipText.joinedEmpty }}</template>
  </p>
</template>
