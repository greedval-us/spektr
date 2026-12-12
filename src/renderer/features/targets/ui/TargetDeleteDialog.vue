<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import type { DeleteTarget } from '../../../api/types.ts';
import { queueText as text } from '../../../resources/targets.js';
import { actions } from '../../../resources/workspace.js';
import { useTargetQueueStore, type RemovalResult } from '../stores/targetQueue.ts';

const props = defineProps<{ name: string; request: DeleteTarget; accountName: string }>();
const emit = defineEmits<{ close: []; complete: [result: RemovalResult] }>();
const queue = useTargetQueueStore();
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const error = ref('');

async function submit() {
  error.value = '';
  try {
    const result = await queue.remove(props.request);
    if (result) emit('complete', result);
  } catch (cause) { error.value = cause instanceof Error ? cause.message : text.invalidResult; }
}

watch(() => queue.generation, () => emit('close'), { flush: 'sync' });
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" data-target-confirm class="session-confirm-dialog" aria-labelledby="target-delete-heading"
    aria-describedby="target-delete-effect" @keydown.esc.stop.prevent="!queue.changing && $emit('close')"
    @cancel.stop.prevent="!queue.changing && $emit('close')">
    <h2 id="target-delete-heading" class="appearance-title">
      {{ request.chatId ? text.confirmLeave(name, accountName, request.expectedUserId) : text.confirmTitle(name) }}
    </h2>
    <p id="target-delete-effect">{{ request.chatId ? text.leaveEffect : accountName ? text.cancelAndLeave(accountName) : text.cancelTarget }}</p>
    <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
    <div class="server-actions">
      <button type="button" class="ui-button action-button" data-target-confirm-cancel autofocus
        :disabled="queue.changing" @click="$emit('close')">{{ actions.cancel }}</button>
      <button type="button" class="ui-button action-button action-danger" data-target-confirm-submit
        :disabled="queue.changing" @click="submit">{{ request.chatId ? text.leave : text.remove }}</button>
    </div>
  </dialog>
</template>
