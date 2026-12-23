<script setup lang="ts">
import { readingLabel } from '../../../resources/sessionHealth.ts';
import { computed, useTemplateRef } from 'vue';
import type { Target } from '../../../api/types.ts';
import { formatSyncedAt, membershipDetailsText } from '../../../resources/sessions.js';
import { queueText as text } from '../../../resources/targets.js';
import { targetPresentation } from '../targetPresentation.js';
import { actions } from '../../../resources/workspace.js';

const props = defineProps<{ target: Target; busy: boolean; checked: boolean }>();
const emit = defineEmits<{ toggle: [range: boolean]; remove: [button: HTMLButtonElement]; retry: []; 'open-import': [] }>();
const row = computed(() => targetPresentation(props.target));
const details = useTemplateRef<HTMLDialogElement>('details');

function selectForRemoval(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLButtonElement) emit('remove', event.currentTarget);
}
</script>

<template>
  <li class="target-row" :data-target-id="target.id">
    <input type="checkbox" data-row-action="select" :checked="checked" :disabled="busy || !row.canRemove"
      :aria-label="text.actionFor(text.select, row.name)" title="Shift + щелчок — выбрать диапазон на странице" @click="$emit('toggle', $event.shiftKey)">
    <div class="target-row-info">
      <button class="ui-button target-name" data-row-action="primary" type="button" :title="row.name" :data-target-info="target.id"
        aria-haspopup="dialog" @click="details?.showModal()">{{ row.name }}</button>
      <span class="target-state" :data-queue-status="target.status" :title="[row.status, target.accountName].filter(Boolean).join(' · ')">
        {{ row.status }}<template v-if="target.accountName"> · {{ target.accountName }}</template>
      </span>
      <span v-if="row.needsInvite && target.chatId && row.name !== target.chatId" class="field-hint">{{ text.chatId(target.chatId) }}</span>
      <span v-if="readingLabel(target.readingState)" class="field-hint">{{ readingLabel(target.readingState) }}</span>
      <span v-if="row.reason || target.attemptCount" class="field-hint target-attempt-info" :title="row.reason">
        {{ row.reason }}<template v-if="row.reason && target.attemptCount"> · </template>{{ target.attemptCount ? row.failureCount : '' }}
      </span>
      <span v-if="row.scheduledAt" class="field-hint">{{ row.scheduleLabel }} · <time :datetime="row.scheduledAt">{{ formatSyncedAt(row.scheduledAt) }}</time></span>
    </div>
    <div class="target-actions">
      <button v-if="row.needsInvite" type="button" data-add-invite class="ui-button target-row-action"
        :title="text.addInvite" :aria-label="text.actionFor(text.addInvite, row.name)" @click="$emit('open-import')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="m10 13 4-4m-6 2-2 2a3.5 3.5 0 0 0 5 5l3-3m-4-5 3-3a3.5 3.5 0 0 1 5 5l-2 2"/>
        </svg><span>{{ text.addInvite }}</span>
      </button>
      <button v-if="row.canRetry" type="button" data-row-action="retry" :data-target-retry="target.id" class="ui-button target-row-action"
        :disabled="busy" :aria-label="text.actionFor(text.retry, row.name)" :title="text.retry" @click="$emit('retry')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="M5 9a7.2 7.2 0 1 1 0 7M5 4v5h5"/>
        </svg><span>{{ text.retry }}</span>
      </button>
      <button v-if="row.canRemove" type="button" data-row-action="remove" :data-target-delete="target.id" class="ui-button target-delete"
        :aria-label="text.actionFor(row.removeLabel, row.name)"
        :title="row.removeLabel"
        :disabled="busy" aria-haspopup="dialog" @click="selectForRemoval">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path v-if="row.retryRemoval" d="M5 9a7.2 7.2 0 1 1 0 7M5 4v5h5"/>
          <path v-else d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>
        </svg>
      </button>
    </div>
    <dialog ref="details" class="session-confirm-dialog target-detail" :data-target-detail="target.id"
      :aria-labelledby="'queue-info-' + target.id">
      <h2 :id="'queue-info-' + target.id" class="appearance-title">{{ text.groupInfo }}</h2>
      <p class="target-reference">{{ row.name }}</p>
      <p v-if="row.awaitingApproval" class="field-hint">{{ text.approvalHint }}</p>
      <dl class="membership-fields">
        <div><dt>{{ text.status }}</dt><dd>{{ row.status }}</dd></div>
        <div v-if="readingLabel(target.readingState)"><dt>Сбор</dt><dd>{{ readingLabel(target.readingState) }}</dd></div>
        <div v-if="target.accountName"><dt>{{ text.session }}</dt><dd>{{ target.accountName }}</dd></div>
        <div v-if="target.chatId"><dt>{{ membershipDetailsText.id }}</dt><dd>{{ target.chatId }}</dd></div>
        <div v-if="row.reason"><dt>{{ row.reasonLabel }}</dt><dd>{{ row.reason }}</dd></div>
        <div v-if="target.attemptCount"><dt>{{ row.countLabel }}</dt><dd>{{ target.attemptCount }}</dd></div>
        <div v-if="row.scheduledAt"><dt>{{ row.scheduleLabel }}</dt><dd><time :datetime="row.scheduledAt">{{ formatSyncedAt(row.scheduledAt) }}</time></dd></div>
      </dl>
      <form method="dialog"><button type="submit" class="ui-button action-button" autofocus>{{ actions.close }}</button></form>
    </dialog>
  </li>
</template>
