<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import type { Target } from '../../../api/types.ts';
import type { PageDirection } from '../../../shared/cursorPagination.ts';
import { targetStatus } from '../../../../shared/contracts/targets.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { pages } from '../../../resources/navigation.ts';
import { queueText as text } from '../../../resources/targets.js';
import { actions } from '../../../resources/workspace.js';
import { useSessionsStore } from '../../sessions/stores/sessions.ts';
import { useTargetQueueStore, type RemovalResult } from '../stores/targetQueue.ts';
import { createPagePolling } from '../../../shared/pagePolling.ts';
import TargetDeleteDialog from './TargetDeleteDialog.vue';
import TargetQueueRow from './TargetQueueRow.vue';
import GroupPagination from '../../../shared/GroupPagination.vue';
import { useGroupPageSize } from '../../../shared/useGroupPageSize.ts';

defineEmits<{ 'open-sessions': []; 'open-import': [] }>();
const queue = useTargetQueueStore();
const sessions = useSessionsStore();
const pending = computed(() => queue.targets.some(target => target.status === targetStatus.pending));
const busy = ref(false);
const error = ref('');
const notice = ref('');
const selected = shallowRef<Target | null>(null);
const refreshButton = useTemplateRef<HTMLButtonElement>('refreshButton');
const pageSize = useGroupPageSize();
let trigger: HTMLButtonElement | undefined;
let mounted = true;

async function load(direction: PageDirection = 'current', manual = false) {
  await queue.readPage(direction, pageSize.value);
  if (!mounted) return;
  if (pending.value) await sessions.refreshParticipation(manual);
  if (mounted) error.value = '';
}

const polling = createPagePolling(() => load(), (cause, background) => {
  error.value = background ? text.refreshError : cause.message;
});

async function refresh(direction: PageDirection = 'current') {
  if (busy.value) return;
  busy.value = true;
  try {
    await polling.refresh(() => load(direction, direction === 'current'));
  } finally { busy.value = false; }
}

function confirmRemoval(target: Target, button: HTMLButtonElement) {
  trigger = button;
  selected.value = target;
}

async function closeRemoval(result?: RemovalResult) {
  selected.value = null;
  if (result) {
    notice.value = text[result.status];
    await polling.refresh(() => load());
  }
  await nextTick();
  (trigger?.isConnected ? trigger : refreshButton.value)?.focus();
}

async function retry(target: Target) {
  error.value = notice.value = '';
  try {
    const result = await queue.retry(target.id);
    if (!result || !mounted) return;
    notice.value = text.retryAccepted;
    await polling.refresh(() => load());
  } catch (cause) { if (mounted) error.value = cause instanceof Error ? cause.message : text.invalidResult; }
}

watch(pageSize, () => polling.refresh(() => load()));
onMounted(() => refresh());
onBeforeUnmount(() => { mounted = false; polling.stop(); });
</script>

<template>
  <div class="queue-toolbar">
    <GroupPagination scope="queue" :label="text.navigation" :page="queue.pageNumber" :has-next="!!queue.nextBeforeId"
      :busy="busy || queue.changing" @navigate="refresh" />
    <button ref="refreshButton" type="button" class="ui-button action-button queue-refresh"
      :disabled="busy || queue.changing" :title="actions.refresh" :aria-label="actions.refresh" @click="refresh()"><ActionIcon name="refresh" /></button>
  </div>
  <p v-if="queue.loaded && !queue.targets.length" class="field-hint">{{ text.empty }}</p>
  <p v-else-if="!queue.loaded && busy" class="field-hint" role="status">{{ text.loading }}</p>
  <div v-if="!error && pending && sessions.acceptsJoins === false" class="connection-prompt">
    <p class="field-hint">{{ text.participationHint }}</p>
    <button type="button" class="ui-button target-text-action" @click="$emit('open-sessions')">{{ pages.sessions.returnLabel }}</button>
  </div>
  <ul v-if="queue.targets.length" class="target-list" :aria-label="text.title">
    <TargetQueueRow v-for="target in queue.targets" :key="target.id" :target="target" :busy="busy || queue.changing"
      @retry="retry(target)" @remove="confirmRemoval(target, $event)" @open-import="$emit('open-import')" />
  </ul>
  <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
  <p v-else-if="notice" class="field-hint" role="status">{{ notice }}</p>
  <TargetDeleteDialog v-if="selected"
    :request="{ id: selected.id, expectedAccountName: selected.accountName || '', expectedChatId: selected.chatId || '' }"
    :name="selected.reference || selected.chatId"
    :account-name="selected.accountName" @close="closeRemoval()" @complete="closeRemoval" />
</template>
