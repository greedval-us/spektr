<script setup lang="ts">
import { cleanupReason } from '../sessionCleanup.ts';
import { cleanupStatuses } from '../../../../shared/contracts/transport.js';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { cleanupText, cleanupTitles as titles } from '../../../resources/sessionCleanup.js';
import { accountLabel, actions } from '../../../resources/workspace.js';
import { useSessionCleanup } from '../useSessionCleanup.ts';

const props = defineProps<{ accountName: string; expectedUserId: string }>();
const emit = defineEmits<{ close: []; changed: [] }>();
const dialog = ref<HTMLDialogElement | null>(null);
const nameInput = ref<HTMLInputElement | null>(null);
const { preview, progress, confirmation, busy, error, jobId, processed, pending, inspect, checkStatus, startCleanup }
  = useSessionCleanup(props.accountName, props.expectedUserId, () => emit('changed'));

watch(preview, value => { if (value) nameInput.value?.focus(); }, { flush: 'post' });
onMounted(() => {
  dialog.value?.showModal();
  inspect();
});
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog cleanup-dialog" aria-labelledby="cleanup-title" @cancel.prevent="$emit('close')">
    <h2 id="cleanup-title" class="appearance-title">{{ accountLabel(cleanupText.title, accountName) }}</h2>
    <div v-if="preview" class="cleanup-body">
      <dl class="cleanup-counts">
        <div><dt>{{ cleanupText.groups }}</dt><dd>{{ preview.groups }}</dd></div>
        <div><dt>{{ cleanupText.channels }}</dt><dd>{{ preview.channels }}</dd></div>
        <div><dt>{{ cleanupText.privateChats }}</dt><dd>{{ preview.privateChats }}</dd></div>
      </dl>
      <p v-if="preview.owned" class="field-hint">{{ cleanupText.owned(preview.owned) }}</p>
      <p v-if="preview.total">{{ cleanupText.confirmation }}</p>
      <p v-else>{{ cleanupText.empty }}</p>
      <p class="field-hint">{{ cleanupText.disableJoins }}</p>
      <form class="cleanup-body" @submit.prevent="startCleanup">
        <label class="preference-label" for="cleanup-confirm-name">{{ cleanupText.enterName }} <strong>{{ accountName }}</strong></label>
        <input id="cleanup-confirm-name" ref="nameInput" v-model="confirmation" class="server-input"
          autocomplete="off" autocapitalize="off" :spellcheck="false" required />
        <div class="server-actions">
          <button data-cleanup-confirm type="submit" class="ui-button action-button action-danger"
            :disabled="busy || confirmation !== accountName">{{ cleanupText.action }}</button>
          <button type="button" class="ui-button action-button" @click="$emit('close')">{{ actions.cancel }}</button>
        </div>
      </form>
    </div>
    <div v-else class="cleanup-body">
      <div v-if="progress" class="cleanup-body" :data-cleanup-status="progress.status">
        <p role="status"><strong>{{ titles[progress.status] }}</strong></p>
        <p v-if="progress.status === cleanupStatuses.queued" class="field-hint">{{ cleanupText.queued }}</p>
        <template v-else-if="progress.status === cleanupStatuses.running">
          <progress v-if="progress.total" :max="progress.total" :value="processed" :aria-label="cleanupText.processed"></progress>
          <p class="field-hint">{{ cleanupText.running(processed, progress.total) }}</p>
        </template>
        <template v-else>
          <dl class="cleanup-counts">
            <div><dt>{{ cleanupText.removed }}</dt><dd>{{ progress.removed }}</dd></div>
            <div><dt>{{ cleanupText.skipped }}</dt><dd>{{ progress.skipped }}</dd></div>
            <div><dt>{{ cleanupText.failed }}</dt><dd>{{ progress.failed }}</dd></div>
          </dl>
          <p v-if="progress.verified" class="field-hint">{{ cleanupText.remaining(progress.remainingDialogs) }}</p>
          <p v-if="progress.unresolvedRequests" class="field-hint">{{ cleanupText.unresolved(progress.unresolvedRequests) }}</p>
        </template>
        <p v-if="cleanupReason(progress)" class="field-hint">{{ cleanupReason(progress) }}</p>
        <p v-if="progress.retryAfterSeconds" class="field-hint">{{ cleanupText.retryAfter(progress.retryAfterSeconds) }}</p>
      </div>
      <p v-else-if="busy" role="status">{{ jobId ? cleanupText.checkingStatus : cleanupText.checkingDialogs }}</p>
      <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
      <div class="server-actions">
        <button data-cleanup-close type="button" class="ui-button action-button" autofocus @click="$emit('close')">{{ actions.close }}</button>
        <button v-if="error && jobId" type="button" class="ui-button action-button" :disabled="busy"
          @click="checkStatus">{{ cleanupText.checkStatus }}</button>
        <button v-if="!busy && !pending && (progress || error)"
          data-cleanup-preview type="button" class="ui-button action-button" @click="inspect(true)">{{ cleanupText.preview }}</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.cleanup-body { display: grid; gap: 10px; }
.cleanup-dialog > .cleanup-body { margin-block-start: 16px; }
.cleanup-dialog p, .cleanup-counts dd { margin: 0; }
.cleanup-dialog .preference-label { display: block; }
.cleanup-counts { display: grid; margin: 0; gap: 4px; }
.cleanup-counts div { display: flex; justify-content: space-between; gap: 12px; }
.cleanup-counts dd { font-weight: 650; font-variant-numeric: tabular-nums; }
.cleanup-dialog progress { width: 100%; accent-color: var(--accent); }
</style>
