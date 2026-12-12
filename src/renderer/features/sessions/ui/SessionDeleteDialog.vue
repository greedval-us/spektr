<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { deleteSessionText as text } from '../../../resources/sessions.js';
import { actions } from '../../../resources/workspace.js';
import { useSessionsStore } from '../stores/sessions.ts';

const props = defineProps<{ accountName: string; expectedRevision?: string }>();
const emit = defineEmits<{ close: [] }>();
const store = useSessionsStore();
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const submitting = shallowRef(false);
const attempted = shallowRef(false);
const session = computed(() => store.sessions.find(row => row.accountName === props.accountName));
const blockedReason = computed(() => {
  if (!session.value) return text.missing;
  if (session.value.connected) return text.active;
  if (!props.expectedRevision) return text.updateServer;
  return props.expectedRevision === session.value.revision ? '' : text.changed;
});

async function confirm() {
  if (submitting.value || blockedReason.value) return;
  submitting.value = true;
  attempted.value = true;
  try {
    if (await store.deleteSession(props.accountName, props.expectedRevision)) emit('close');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog" :data-delete-session="accountName"
    aria-labelledby="session-delete-title" aria-describedby="session-delete-description"
    @cancel.prevent="!submitting && emit('close')">
    <h2 id="session-delete-title" class="appearance-title">{{ text.title(accountName) }}</h2>
    <p id="session-delete-description">{{ blockedReason || text.effect }}</p>
    <p v-if="!blockedReason && attempted && store.error" class="field-hint server-error" role="alert">{{ store.error }}</p>
    <div class="server-actions">
      <button data-delete-cancel type="button" class="ui-button action-button" :disabled="submitting"
        autofocus @click="emit('close')">{{ blockedReason ? actions.close : actions.cancel }}</button>
      <button v-if="!blockedReason" data-delete-confirm type="button" class="ui-button action-button action-danger"
        :disabled="submitting" @click="confirm">{{ submitting ? text.pending : text.action }}</button>
    </div>
  </dialog>
</template>
