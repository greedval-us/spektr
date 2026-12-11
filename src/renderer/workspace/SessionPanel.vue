<script setup>
import { storeToRefs } from 'pinia';
import { nextTick, ref, watch } from 'vue';
import { connectedNotice, sessionText } from '../resources/sessions.js';
import { actions } from '../resources/workspace.js';
import { useSessionsStore } from '../stores/sessions.js';
import SessionLogin from './SessionLogin.vue';
import SessionCleanup from './SessionCleanup.vue';
import SessionDeleteDialog from './SessionDeleteDialog.vue';
import SessionErrorJournal from './SessionErrorJournal.vue';
import SessionTargets from './SessionTargets.vue';
import SessionRow from './SessionRow.vue';
import { useSessionDialogs } from './useSessionDialogs.js';
import { createPagePolling } from './pagePolling.js';

const props = defineProps({
  authorized: { type: Boolean, required: true },
  pendingLogin: { type: Boolean, default: false },
});
const emit = defineEmits(['request-login', 'login-opened']);
const store = useSessionsStore();
const { sessions, ready, busy, error, notice } = storeToRefs(store);
const creating = ref(false);
const newButton = ref(null);
const { dialog, openDialog, closeDialog } = useSessionDialogs(sessions, newButton);

function openForm() {
  if (!props.authorized) {
    emit('request-login');
    return;
  }
  creating.value = true;
  notice.value = '';
  error.value = '';
}

async function closeForm(accountName) {
  creating.value = false;
  if (accountName) notice.value = connectedNotice(accountName);
  if (accountName || !ready.value) await store.refresh();
  await nextTick();
  newButton.value?.focus();
}

function refreshCounts() {
  return store.refresh(undefined, true);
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

watch([() => props.authorized, creating], ([authorized, inLogin], _, onCleanup) => {
  if (!authorized || inLogin) return;
  const polling = createPagePolling(refreshCounts, cause => { error.value = cause.message; });
  onCleanup(polling.stop);
  polling.refresh(() => ready.value ? refreshCounts() : store.refresh());
}, { immediate: true });
</script>

<template>
  <section class="surface-panel workspace-panel" :aria-label="sessionText.manage">
    <SessionLogin v-if="creating" @cancel="closeForm()" @connected="closeForm" />
    <template v-else>
      <div class="server-actions">
        <button id="new-session" ref="newButton" type="button" class="ui-button action-button action-primary"
          :disabled="busy" @click="openForm">{{ sessionText.newSession }}</button>
        <button v-if="authorized" type="button" class="ui-button action-button" :disabled="busy" @click="store.refresh()">{{ actions.refresh }}</button>
      </div>
      <slot v-if="!authorized" name="connection" />
      <ul v-else-if="sessions.length" class="session-list" :aria-label="sessionText.list">
        <SessionRow v-for="session in sessions" :key="session.accountName" :session="session" :busy="busy"
          @open="openDialog('groups', session, $event)" @cleanup="openDialog('cleanup', session, $event)"
          @delete="openDialog('delete', session, $event)" @journal="openDialog('journal', session, $event)"
          @connect="store.refresh(session.accountName)" @participation="store.setParticipation(session.accountName, $event)" />
      </ul>
      <p v-else-if="ready" class="field-hint" role="status">{{ sessionText.empty }}</p>
      <p v-else-if="busy" class="field-hint" role="status">{{ sessionText.loading }}</p>
      <p v-if="notice" data-session-notice class="field-hint" role="status">{{ notice }}</p>
      <p v-if="error && dialog?.kind !== 'delete'" class="field-hint server-error" role="alert">{{ error }}</p>
    </template>
    <SessionTargets v-if="dialog?.kind === 'groups'" :key="dialog.accountName" :account-name="dialog.accountName"
      @synced="refreshCounts" @close="closeGroups" />
    <SessionCleanup v-if="dialog?.kind === 'cleanup'" :key="dialog.accountName" :account-name="dialog.accountName"
      @changed="store.refresh()" @close="closeDialog" />
    <SessionDeleteDialog v-if="dialog?.kind === 'delete'" :account-name="dialog.accountName" @close="closeDialog" />
    <SessionErrorJournal v-if="dialog?.kind === 'journal'" :key="dialog.accountName" :account-name="dialog.accountName"
      @close="closeDialog" />
  </section>
</template>
