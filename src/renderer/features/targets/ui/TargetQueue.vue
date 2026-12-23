<script setup lang="ts">
import FilterReset from '../../../shared/FilterReset.vue';
import SearchField from '../../../shared/SearchField.vue';
import { navigateRows } from '../../../shared/rowNavigation.ts';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { useQueueSelection } from '../useQueueSelection.ts';
import ActionIcon from '../../../shared/ActionIcon.vue';
import type { Target } from '../../../api/types.ts';
import type { PageDirection } from '../../../shared/cursorPagination.ts';
import { targetListStatus as targetStatus } from '../../../../shared/contracts/targets.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { pages } from '../../../resources/navigation.ts';
import { queueText as text, targetStatusLabel } from '../../../resources/targets.js';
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
const search = ref('');
const status = ref('');
const statuses = Object.values(targetStatus).filter(value => value !== targetStatus.removed);
const filtering = computed(() => !!search.value.trim() || !!status.value);
const { chosen, page, all, some, retryable, confirming, running, progress, clear, toggle, selectRow, run } = useQueueSelection();
queue.setFilters('', '');

const sessions = useSessionsStore();
const pending = computed(() => queue.targets.some(target => target.status === targetStatus.pending));
const busy = ref(false);
const locked = computed(() => busy.value || running.value || queue.changing);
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
    const removed = chosen.value.get(result.id);
    if (removed) toggle([removed], false);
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
    toggle([target], false);
    notice.value = text.retryAccepted;
    await polling.refresh(() => load());
  } catch (cause) { if (mounted) error.value = cause instanceof Error ? cause.message : text.invalidResult; }
}

async function applySelection(action: 'retry' | 'remove') {
  notice.value = error.value = '';
  const summary = await run(action);
  if (!mounted || !summary) return;
  notice.value = summary;
  await polling.refresh(() => load());
}

const searchBox = useTemplateRef('searchBox');
function resetFilters() {
  search.value = status.value = '';
  searchBox.value?.focus();
}

watch([search, status], ([term, state], [, previous], cleanup) => {
  clear();
  notice.value = error.value = '';
  queue.setFilters(term.trim(), state);
  const timer = setTimeout(() => polling.refresh(() => load()), term.trim() && state === previous ? 250 : 0);
  cleanup(() => clearTimeout(timer));
});

watch(pageSize, () => polling.refresh(() => load()));
onMounted(() => refresh());
onBeforeUnmount(() => { mounted = false; polling.stop(); });
</script>

<template>
  <div class="target-toolbar">
    <div class="queue-filters">
      <SearchField ref="searchBox" v-model="search" maxlength="256" :disabled="running"
        :placeholder="text.search" :aria-label="text.search" />
      <select v-model="status" class="ui-select" :class="{ filtered: status }"
        :title="status ? targetStatusLabel(status) : text.allStatuses" :aria-label="text.status" :disabled="running">
        <option value="">{{ text.allStatuses }}</option>
        <option v-for="value in statuses" :key="value" :value="value">{{ targetStatusLabel(value) }}</option>
      </select>
      <FilterReset v-if="status" :disabled="running" :label="text.resetSearch" @click="resetFilters" />
    </div>
    <div class="target-actions">
      <button type="button" class="ui-button action-button action-primary" :disabled="running" :aria-label="text.add" :title="text.add"
        @click="$emit('open-import')"><ActionIcon name="add" /><span>{{ text.add }}</span></button>
      <button ref="refreshButton" type="button" class="ui-button action-button queue-refresh"
        :disabled="locked" :title="actions.refresh" :aria-label="actions.refresh" @click="refresh()"><ActionIcon name="refresh" /></button>
    </div>
  </div>
  <p v-if="queue.loaded && !queue.targets.length" class="field-hint" role="status">{{ filtering ? text.noMatches : text.empty }}</p>
  <p v-else-if="!queue.loaded && !error" class="field-hint" role="status">{{ text.loading }}</p>
  <div class="target-actions queue-selection">
    <label v-if="page.length || chosen.size" class="workspace-checkbox" :title="text.selectPage">
      <input type="checkbox" :checked="all" :indeterminate="some && !all" :disabled="locked || !page.length"
        @change="toggle(page, !all)" :aria-label="text.selectPage"><span>Выбрать<span class="selection-context"> страницу</span></span>
    </label>
    <template v-if="chosen.size">
      <span class="field-hint">{{ text.selected }} · {{ chosen.size }}</span>
      <button v-if="retryable.length" class="ui-button action-button" :disabled="locked"
        @click="applySelection('retry')">{{ text.retry }} ({{ retryable.length }})</button>
      <button class="ui-button action-button action-danger" :disabled="locked"
        @click="confirming = true">{{ text.remove }} ({{ chosen.size }})</button>
      <button class="ui-button action-button" :disabled="locked" @click="clear">{{ text.clear }}</button>
    </template>
    <GroupPagination scope="queue" :label="text.navigation" :page="queue.pageNumber" :has-next="!!queue.nextBeforeId"
      :busy="locked" @navigate="refresh" />
  </div>
  <p v-if="progress" class="field-hint" role="status">{{ progress }}</p>
  <DetailDialog v-model="confirming" compact :title="text.confirmBulk">
    <p>{{ text.bulkWarning }}</p>
    <ul><li v-for="item in chosen.values()" :key="item.id">
      {{ item.reference || item.chatId }} <span v-if="item.accountName">· {{ item.accountName }}</span>
    </li></ul>
    <template #actions>
      <button class="ui-button action-button" @click="confirming = false">{{ actions.cancel }}</button>
      <button class="ui-button action-button action-danger" :disabled="locked"
        @click="applySelection('remove')">{{ text.remove }} ({{ chosen.size }})</button>
    </template>
  </DetailDialog>
  <div v-if="!error && pending && sessions.acceptsJoins === false" class="connection-prompt">
    <p class="field-hint">{{ text.participationHint }}</p>
    <button type="button" class="ui-button target-text-action" @click="$emit('open-sessions')">{{ pages.sessions.returnLabel }}</button>
  </div>
  <ul v-if="queue.targets.length" :key="queue.pageNumber" class="target-list result-pane" @keydown="navigateRows" :aria-label="text.title">
    <TargetQueueRow v-for="target in queue.targets" :key="target.id" :target="target" :busy="locked" :checked="chosen.has(target.id)"
      @toggle="selectRow(target, $event)"
      @retry="retry(target)" @remove="confirmRemoval(target, $event)" @open-import="$emit('open-import')" />
  </ul>
  <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
  <p v-else-if="notice" class="field-hint" role="status">{{ notice }}</p>
  <TargetDeleteDialog v-if="selected"
    :request="{ id: selected.id, expectedAccountName: selected.accountName || '', expectedChatId: selected.chatId || '' }"
    :name="selected.reference || selected.chatId"
    :account-name="selected.accountName" @close="closeRemoval()" @complete="closeRemoval" />
</template>
