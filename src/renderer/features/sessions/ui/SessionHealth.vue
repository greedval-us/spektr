<script setup lang="ts">
import { computed } from 'vue';
import type { Session } from '../../../api/types.ts';
import { collectionLabel, healthText as text, healthTime } from '../../../resources/sessionHealth.ts';

const props = defineProps<{ session: Session }>();
const times = computed(() => [
  [text.lastRequest, props.session.lastRequestAt],
  [text.lastMessage, props.session.lastMessageAt],
  [text.lastSweep, props.session.lastSweepAt],
  [text.lastSync, props.session.lastSyncAt],
] as const);
</script>

<template>
  <div class="session-health">
    <span v-if="session.reconnectAt">{{ text.retry }} · {{ healthTime(session.reconnectAt) }}</span>
    <span v-if="session.restricted" class="health-warning">{{ text.restricted }}</span>
    <span v-if="session.membershipState === 'syncing'">{{ text.syncing }}</span>
    <span v-if="session.membershipState === 'error'" class="health-warning">{{ text.syncError }}</span>
    <details v-if="session.collectionState">
      <summary :class="{ 'health-warning': ['error', 'stale'].includes(session.collectionState) || session.failedChats }">
        {{ text.details }} · {{ collectionLabel(session.collectionState) ?? text.empty }}
        <template v-if="session.waitUntil"> · {{ text.wait }} {{ healthTime(session.waitUntil) }}</template>
        <template v-if="session.failedChats"> · {{ text.failed }} {{ session.failedChats }}</template>
        <template v-if="session.collectionState === 'current' && session.deferredDiscussions"> · {{ text.deferred }}</template>
      </summary>
      <dl class="session-metrics">
        <div v-for="[title, time] in times" :key="title">
          <dt>{{ title }}</dt><dd>{{ time ? healthTime(time) : text.empty }}</dd>
        </div>
        <div><dt>{{ text.checked }}</dt><dd>{{ session.checkedMessages ?? text.empty }}</dd></div>
        <div><dt>{{ text.matched }}</dt><dd>{{ session.matchedMessages ?? text.empty }}</dd></div>
        <div><dt>{{ text.failed }}</dt><dd>{{ session.failedChats ?? text.empty }}</dd></div>
        <div v-if="session.discussionChannels && session.deferredDiscussions != null">
          <dt>{{ text.discussions }}</dt><dd>{{ session.deferredDiscussions }} из {{ session.discussionChannels }}</dd>
        </div>
      </dl>
      <span>{{ session.discussionChannels ? text.discussionScope + ' ' : '' }}{{ text.scope }}</span>
    </details>
  </div>
</template>
