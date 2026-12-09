<script setup>
import { storeToRefs } from 'pinia';
import { nextTick, ref, watch } from 'vue';
import { connectedNotice, sessionText } from '../resources/sessions.js';
import { actions } from '../resources/workspace.js';
import { useSessionsStore } from '../stores/sessions.js';
import SessionLogin from './SessionLogin.vue';
import SessionCleanup from './SessionCleanup.vue';
import SessionDeleteDialog from './SessionDeleteDialog.vue';
import SessionTargets from './SessionTargets.vue';
import SessionRow from './SessionRow.vue';
import { createPagePolling } from './pagePolling.js';

const props = defineProps({
  authorized: { type: Boolean, required: true },
  pendingLogin: { type: Boolean, default: false },
});
const emit = defineEmits(['request-login', 'login-opened']);
const store = useSessionsStore();
const { sessions, ready, busy, error, notice } = storeToRefs(store);
const selectedSession = ref('');
const cleanupAccount = ref('');
const deleteAccount = ref('');
const creating = ref(false);
const newButton = ref(null);
let groupsButton;
let deleteButton;

function openForm() {
  if (!props.authorized) {
    emit('request-login');
    return;
  }
  creating.value = true;
  notice.value = '';
  error.value = '';
}

function cleanupChanged(accountName) {
  if (selectedSession.value === accountName) selectedSession.value = '';
  store.refresh();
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

function openGroups(accountName, button) {
  groupsButton = button;
  selectedSession.value = accountName;
}

function openDeletion(accountName, button) {
  deleteButton = button;
  deleteAccount.value = accountName;
}

async function closeDeletion() {
  deleteAccount.value = '';
  await nextTick();
  (deleteButton?.isConnected ? deleteButton : newButton.value)?.focus();
}

async function closeGroups() {
  selectedSession.value = '';
  refreshCounts();
  await nextTick();
  if (groupsButton?.isConnected) groupsButton.focus();
}

watch(sessions, rows => {
  if (!rows.some(session => session.accountName === selectedSession.value)) selectedSession.value = '';
  if (!rows.some(session => session.accountName === cleanupAccount.value && session.connected)) cleanupAccount.value = '';
});

watch([() => props.authorized, () => props.pendingLogin], ([authorized, pending]) => {
  if (!authorized) {
    selectedSession.value = '';
    cleanupAccount.value = '';
    deleteAccount.value = '';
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
          @open="openGroups(session.accountName, $event)" @cleanup="cleanupAccount = session.accountName"
          @delete="openDeletion(session.accountName, $event)"
          @connect="store.refresh(session.accountName)" @participation="store.setParticipation(session.accountName, $event)" />
      </ul>
      <p v-else-if="ready" class="field-hint" role="status">{{ sessionText.empty }}</p>
      <p v-else-if="busy" class="field-hint" role="status">{{ sessionText.loading }}</p>
      <p v-if="notice" data-session-notice class="field-hint" role="status">{{ notice }}</p>
      <p v-if="error && !deleteAccount" class="field-hint server-error" role="alert">{{ error }}</p>
    </template>
    <SessionTargets v-if="selectedSession" :key="selectedSession" :account-name="selectedSession"
      @synced="refreshCounts" @close="closeGroups" />
    <SessionCleanup v-if="cleanupAccount" :key="cleanupAccount" :account-name="cleanupAccount"
      @changed="cleanupChanged(cleanupAccount)" @close="cleanupAccount = ''" />
    <SessionDeleteDialog v-if="deleteAccount" :account-name="deleteAccount" @close="closeDeletion" />
  </section>
</template>

