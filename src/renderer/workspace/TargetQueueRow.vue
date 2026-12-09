<script setup>
import { computed, ref } from 'vue';
import { formatSyncedAt, membershipDetailsText } from '../resources/sessions.js';
import { queueText as text, targetFailureLabel, targetStatusLabel } from '../resources/targets.js';
import { actions } from '../resources/workspace.js';

const props = defineProps({ target: { type: Object, required: true }, busy: Boolean });
defineEmits(['remove', 'retry', 'open-import']);
const name = computed(() => props.target.reference || props.target.chatId);
const reason = computed(() => targetFailureLabel(props.target.failureReason, props.target.status));
const status = computed(() => props.target.nextAttemptAt && ['pending', 'assigned', 'joining'].includes(props.target.status)
  ? text.retryScheduled : targetStatusLabel(props.target.status));
const awaitingApproval = computed(() => props.target.status === 'awaiting_approval');
const scheduledAt = computed(() => awaitingApproval.value
  ? props.target.nextCheckAt || props.target.nextAttemptAt : props.target.nextAttemptAt);
const scheduleLabel = computed(() => awaitingApproval.value ? text.nextCheck : text.nextAttempt);
const failureCount = computed(() => awaitingApproval.value
  ? text.checkFailures(props.target.attemptCount) : text.attempts(props.target.attemptCount));
const details = ref(null);
</script>

<template>
  <li class="target-row" :data-target-id="target.id">
    <div class="target-row-info">
      <button class="ui-button target-name" type="button" :title="name" :data-target-info="target.id"
        aria-haspopup="dialog" @click="details.showModal()">{{ name }}</button>
      <span class="target-state" :data-queue-status="target.status" :title="status">
        {{ status }}<template v-if="target.accountName"> · {{ target.accountName }}</template>
      </span>
      <span v-if="target.status === 'needs_invite' && target.chatId && name !== target.chatId" class="field-hint">{{ text.chatId(target.chatId) }}</span>
      <span v-if="reason || target.attemptCount" class="field-hint target-attempt-info">
        {{ reason }}<template v-if="reason && target.attemptCount"> · </template>{{ target.attemptCount ? failureCount : '' }}
      </span>
      <span v-if="scheduledAt" class="field-hint">{{ scheduleLabel }} · <time :datetime="scheduledAt">{{ formatSyncedAt(scheduledAt) }}</time></span>
    </div>
    <div class="target-actions">
      <button v-if="target.status === 'needs_invite'" type="button" data-add-invite class="ui-button target-row-action"
        :title="text.addInvite" :aria-label="text.actionFor(text.addInvite, name)" @click="$emit('open-import')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="m10 13 4-4m-6 2-2 2a3.5 3.5 0 0 0 5 5l3-3m-4-5 3-3a3.5 3.5 0 0 1 5 5l-2 2"/>
        </svg><span>{{ text.addInvite }}</span>
      </button>
      <button v-if="target.status === 'failed'" type="button" :data-target-retry="target.id" class="ui-button target-row-action"
        :disabled="busy" :aria-label="text.actionFor(text.retry, name)" :title="text.retry" @click="$emit('retry')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="M5 9a7.2 7.2 0 1 1 0 7M5 4v5h5"/>
        </svg><span>{{ text.retry }}</span>
      </button>
      <button v-if="target.status !== 'removing'" type="button" :data-target-delete="target.id" class="ui-button target-delete"
        :aria-label="text.actionFor(target.status === 'remove_failed' ? text.retryLeave : text.remove, name)"
        :title="target.status === 'remove_failed' ? text.retryLeave : text.remove"
        :disabled="busy" aria-haspopup="dialog" @click="$emit('remove', $event.currentTarget)">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path v-if="target.status === 'remove_failed'" d="M5 9a7.2 7.2 0 1 1 0 7M5 4v5h5"/>
          <path v-else d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>
        </svg>
      </button>
    </div>
    <dialog ref="details" class="session-confirm-dialog target-detail" :data-target-detail="target.id"
      :aria-labelledby="'queue-info-' + target.id">
      <h2 :id="'queue-info-' + target.id" class="appearance-title">{{ text.groupInfo }}</h2>
      <p class="target-reference">{{ name }}</p>
      <p v-if="awaitingApproval" class="field-hint">{{ text.approvalHint }}</p>
      <dl class="membership-fields">
        <div><dt>{{ text.status }}</dt><dd>{{ status }}</dd></div>
        <div v-if="target.accountName"><dt>{{ text.session }}</dt><dd>{{ target.accountName }}</dd></div>
        <div v-if="target.chatId"><dt>{{ membershipDetailsText.id }}</dt><dd>{{ target.chatId }}</dd></div>
        <div v-if="reason"><dt>{{ awaitingApproval ? text.checkIssue : text.reason }}</dt><dd>{{ reason }}</dd></div>
        <div v-if="target.attemptCount"><dt>{{ awaitingApproval ? text.checkCount : text.attemptCount }}</dt><dd>{{ target.attemptCount }}</dd></div>
        <div v-if="scheduledAt"><dt>{{ scheduleLabel }}</dt><dd><time :datetime="scheduledAt">{{ formatSyncedAt(scheduledAt) }}</time></dd></div>
      </dl>
      <form method="dialog"><button type="submit" class="ui-button action-button" autofocus>{{ actions.close }}</button></form>
    </dialog>
  </li>
</template>
