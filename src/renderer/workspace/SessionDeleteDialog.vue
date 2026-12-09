<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { deleteSessionText as text } from '../resources/sessions.js';
import { actions } from '../resources/workspace.js';
import { useSessionsStore } from '../stores/sessions.js';

const props = defineProps({ accountName: { type: String, required: true } });
const emit = defineEmits(['close']);
const store = useSessionsStore();
const dialog = ref(null);
const submitting = ref(false);
const attempted = ref(false);
const session = computed(() => store.sessions.find(row => row.accountName === props.accountName));
const canDelete = computed(() => !!session.value && !session.value.connected);

async function confirm() {
  if (submitting.value || !canDelete.value) return;
  submitting.value = true;
  attempted.value = true;
  try {
    if (await store.deleteSession(props.accountName)) emit('close');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog" :data-delete-session="accountName"
    aria-labelledby="session-delete-title" aria-describedby="session-delete-description"
    @cancel.prevent="!submitting && emit('close')">
    <h2 id="session-delete-title" class="appearance-title">{{ text.title(accountName) }}</h2>
    <p id="session-delete-description">{{ canDelete ? text.effect : session ? text.active : text.missing }}</p>
    <p v-if="canDelete && attempted && store.error" class="field-hint server-error" role="alert">{{ store.error }}</p>
    <div class="server-actions">
      <button data-delete-cancel type="button" class="ui-button action-button" :disabled="submitting"
        autofocus @click="emit('close')">{{ canDelete ? actions.cancel : actions.close }}</button>
      <button v-if="canDelete" data-delete-confirm type="button" class="ui-button action-button action-danger"
        :disabled="submitting" @click="confirm">{{ submitting ? text.pending : text.action }}</button>
    </div>
  </dialog>
</template>
