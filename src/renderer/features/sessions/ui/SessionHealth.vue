<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { computed, ref } from 'vue';
import type { Session } from '../../../api/types.ts';
import { collectionLabel, healthText as text, healthTime } from '../../../resources/sessionHealth.ts';

const props = defineProps<{ session: Session }>();
const visible = ref(false);
const rpc = computed(() => props.session.rpcActivity);
const usage = computed(() => rpc.value?.usage);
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
    <template v-if="session.collectionState">
      <button class="ui-button health-trigger" type="button" aria-haspopup="dialog" :title="text.details"
        :aria-description="text.details + ' · ' + session.accountName"
        @click="visible = true" :class="{ 'health-warning': ['error', 'stale'].includes(session.collectionState) || session.failedChats }">
        <ActionIcon name="pulse" />
        <span>
          {{ collectionLabel(session.collectionState) ?? text.empty }}
          <template v-if="session.waitUntil"> · {{ text.wait }} {{ healthTime(session.waitUntil) }}</template>
          <template v-if="session.failedChats"> · {{ text.failed }} {{ session.failedChats }}</template>
          <template v-if="session.collectionState === 'current' && session.deferredDiscussions"> · {{ text.deferred }}</template>
        </span>
      </button>
      <DetailDialog v-if="visible" v-model="visible" :title="text.details + ' · ' + session.accountName" wide>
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
          <div v-if="session.idleForums != null && session.idleDiscussions != null">
            <dt>{{ text.idle }}</dt><dd>{{ session.idleForums }} / {{ session.idleDiscussions }}</dd>
          </div>
          <template v-if="rpc">
            <div><dt>{{ text.requests }}</dt><dd>{{ rpc.minute }} / {{ rpc.hour }} / {{ rpc.day }}</dd></div>
            <div><dt>{{ text.queued }}</dt><dd>{{ rpc.queued }}</dd></div>
            <div v-if="rpc.accountGapMs != null">
              <dt>{{ text.accountGap }}</dt>
              <dd>{{ rpc.accountGapMs }}<template v-if="rpc.recovering"> · {{ text.recovering }}</template></dd>
            </div>
            <div v-if="usage"><dt>{{ text.queueTime }}</dt><dd>{{ usage.averageQueueMs }}</dd></div>
            <div><dt>{{ text.latency }}</dt><dd>{{ rpc.averageMs }}</dd></div>
            <div><dt>{{ text.waits }}</dt><dd>{{ rpc.floodWaits }}</dd></div>
            <div v-if="usage"><dt>{{ text.shared }}</dt><dd>{{ usage.sharedReads }}</dd></div>
          </template>
        </dl>
        <details name="session-metrics" v-if="usage" class="session-usage">
          <summary>{{ text.usage }}</summary>
          <dl class="session-metrics">
            <div><dt>{{ text.interactive }}</dt><dd>{{ usage.interactive }}</dd></div>
            <div><dt>{{ text.live }}</dt><dd>{{ usage.live }}</dd></div>
            <div><dt>{{ text.background }}</dt><dd>{{ usage.background }}</dd></div>
            <div><dt>{{ text.retryRequests }}</dt><dd>{{ usage.retry }}</dd></div>
            <div><dt>{{ text.probes }}</dt><dd>{{ usage.probes }}</dd></div>
          </dl>
        </details>
        <details name="session-metrics" v-if="rpc?.methods?.length">
          <summary>{{ text.methods }}</summary>
          <span>{{ text.methodCounts }}</span>
          <dl class="session-metrics">
            <div v-for="row in rpc.methods" :key="row.method">
              <dt>{{ row.method }}</dt><dd>{{ row.requests }} / {{ row.floodWaits }}</dd>
            </div>
          </dl>
        </details>
        <span>{{ session.discussionChannels ? text.discussionScope + ' ' : '' }}{{ text.scope }}</span>
      </DetailDialog>
    </template>
  </div>
</template>
