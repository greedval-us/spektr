<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { shallowRef, useTemplateRef, watch } from 'vue';
import { sessionText } from '../../../resources/sessions.js';
import type { ConnectedSession } from '../../../api/types.ts';
import { pages } from '../../../resources/navigation.ts';
import { actions } from '../../../resources/workspace.js';
import { useSessionsStore } from '../stores/sessions.ts';
import SessionLogin from './SessionLogin.vue';
import SessionCleanup from './SessionCleanup.vue';
import SessionDeleteDialog from './SessionDeleteDialog.vue';
import SessionErrorJournal from './SessionErrorJournal.vue';
import SessionTargets from '../../targets/ui/SessionTargets.vue';
import SessionList from './SessionList.vue';
import { useSessionDialogs } from '../useSessionDialogs.ts';
import { useSessionPolling } from '../useSessionPolling.ts';

const props = defineProps<{ authorized: boolean; pendingLogin?: boolean }>();
const emit = defineEmits<{ 'request-login': []; 'login-opened': [] }>();
const store = useSessionsStore();
const { sessions, ready, busy, error, notice } = storeToRefs(store);
const creating = shallowRef(false);
const newButton = useTemplateRef<HTMLButtonElement>('newButton');
const { dialog, openDialog, closeDialog } = useSessionDialogs(sessions, newButton);

function openForm() {
  if (!props.authorized) {
    emit('request-login');
    return;
  }
  creating.value = true;
  store.clearNotice();
  error.value = '';
}

async function closeForm(connected?: ConnectedSession) {
  creating.value = false;
  await waitForList(connected);
  newButton.value?.focus();
}

function closeGroups() {
  closeDialog();
  refreshCounts();
}

watch([() => props.authorized, () => props.pendingLogin], ([authorized, pending]) => {
  if (!authorized) {
    closeDialog();
    creating.value = false;
  } else if (pending) {
    openForm();
    emit('login-opened');
  }
}, { immediate: true });

const { pollError, refreshCounts, waitForList } = useSessionPolling(store, () => props.authorized && !creating.value);
</script>

<template>
  <div class="page-header">
    <h1 id="workspace-heading" class="page-title">{{ pages.sessions.label }}</h1>
    <div v-if="!creating" class="server-actions session-toolbar">
      <button id="new-session" ref="newButton" type="button" class="ui-button action-button" :class="{ 'action-primary': authorized }"
        :disabled="busy" @click="openForm">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
        {{ sessionText.newSession }}
      </button>
      <button v-if="authorized" type="button" class="ui-button action-button" :disabled="busy" @click="store.refresh()">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M13.5 6a5.7 5.7 0 1 0 0 4M14 2v4h-4" stroke-linejoin="round" stroke-linecap="round"/>
        </svg>
        {{ actions.refresh }}
      </button>
    </div>
  </div>
  <section class="surface-panel workspace-panel" :aria-label="sessionText.manage">
    <SessionLogin v-if="creating" @cancel="closeForm()" @connected="closeForm" />
    <template v-else>
      <slot v-if="!authorized" name="connection" />
      <SessionList v-else-if="sessions.length" :sessions="sessions" :busy="busy"
        @dialog="openDialog" @connect="store.refresh($event)" @participation="store.setParticipation" />
      <p v-else-if="ready" class="field-hint" role="status">{{ sessionText.empty }}</p>
      <p v-else-if="busy" class="field-hint" role="status">{{ sessionText.loading }}</p>
      <p v-if="notice" data-session-notice class="field-hint" role="status">{{ notice }}</p>
      <p v-if="(error || pollError) && dialog?.kind !== 'delete'" class="field-hint server-error" role="alert">{{ error || pollError }}</p>
    </template>
    <SessionTargets v-if="dialog?.kind === 'groups'" :key="dialog.accountName" :account-name="dialog.accountName"
      @synced="refreshCounts" @close="closeGroups" />
    <SessionCleanup v-if="dialog?.kind === 'cleanup'" :key="dialog.userId" :account-name="dialog.accountName"
      :expected-user-id="dialog.userId"
      @changed="store.refresh()" @close="closeDialog" />
    <SessionDeleteDialog v-if="dialog?.kind === 'delete'" :account-name="dialog.accountName"
      :expected-revision="dialog.revision ?? ''" @close="closeDialog" />
    <SessionErrorJournal v-if="dialog?.kind === 'journal'" :key="dialog.accountName" :account-name="dialog.accountName"
      @close="closeDialog" />
  </section>
</template>
