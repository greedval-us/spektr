<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { journalText as text, sessionErrorContext } from '../../../resources/sessionErrors.js';
import { actions } from '../../../resources/workspace.js';
import { useSessionErrorJournal } from '../useSessionErrorJournal.js';

const props = defineProps<{ accountName: string }>();
const emit = defineEmits<{ close: [] }>();
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const body = useTemplateRef<HTMLDivElement>('body');
const list = useTemplateRef<HTMLOListElement>('list');
const { rows, nextBeforeId, hasNewer, loading, error, readPage, showNewer } = useSessionErrorJournal(() => props.accountName);

async function focusEntry(id?: string) {
  if (!id) return;
  await nextTick();
  list.value?.querySelector<HTMLElement>(`[data-session-error-id="${id}"]`)?.focus();
}

async function load(append = false) {
  const page = await readPage(append);
  if (!page) return;
  if (append) return focusEntry(page.entries[0]?.id ?? rows.value.at(-1)?.entry.id);
  await nextTick();
  if (body.value) body.value.scrollTop = 0;
}

async function loadNewer() {
  await focusEntry(await showNewer());
}

onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-targets-dialog journal-dialog" :data-session-errors="accountName"
    aria-labelledby="journal-title journal-account" @cancel.prevent="emit('close')">
    <header class="membership-window-header journal-header">
      <div>
        <h2 id="journal-title" class="appearance-title">{{ text.title }}</h2>
        <span id="journal-account" class="field-hint" :title="accountName">Сессия «{{ accountName }}»</span>
      </div>
      <div class="journal-actions">
        <button data-session-errors-refresh class="ui-button action-button" type="button" :disabled="loading"
          :title="actions.refresh" :aria-label="actions.refresh" @click="load()"><ActionIcon name="refresh" /></button>
        <button data-session-errors-close class="ui-button action-button" type="button" autofocus
          @click="emit('close')">{{ actions.close }}</button>
      </div>
    </header>
    <p v-if="error" class="journal-status field-hint server-error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="journal-status field-hint" role="status">{{ text.load }}</p>
    <div v-if="rows.length || (!loading && !error)" ref="body" class="journal-body">
      <p v-if="!rows.length" class="journal-feedback field-hint" role="status">{{ text.empty }}</p>
      <template v-if="rows.length">
        <button v-if="hasNewer" data-session-errors-newer class="ui-button action-button journal-more" type="button"
          :disabled="loading" @click="loadNewer">{{ text.newer }}</button>
        <div class="journal-columns" aria-hidden="true">
          <span>{{ text.occurred }}</span><span>{{ text.details }}</span><span>{{ text.retry }}</span>
        </div>
        <ol ref="list" class="journal-list" :aria-label="text.title">
          <li v-for="{ entry, operation, reason, retry, occurred, deadline } in rows" :key="entry.id"
            :data-session-error-id="entry.id" class="journal-row" tabindex="-1">
            <time v-if="occurred" :datetime="entry.occurredAt" class="journal-timestamp">
              <span>{{ occurred.time }}</span> <small>{{ occurred.day }}</small>
            </time>
            <div class="journal-cause">
              <strong :title="entry.method || undefined">{{ operation }}</strong>
              <small v-if="entry.chatId || entry.stage">{{ sessionErrorContext(entry) }}</small>
              <p>{{ reason }}</p>
              <code>{{ entry.reason }}<template v-if="entry.rpcCode"> · {{ entry.rpcCode }}</template></code>
            </div>
            <div class="journal-retry" role="group" :aria-label="text.retry" :data-session-error-retry="retry.kind">
              <span class="journal-retry-heading" aria-hidden="true">{{ text.retry }}</span>
              <span class="journal-retry-label">{{ retry.label }}</span>
              <time v-if="deadline" :datetime="entry.retryAt">{{ deadline.day }} · {{ deadline.time }}</time>
            </div>
          </li>
        </ol>
      </template>
      <button v-if="nextBeforeId" data-session-errors-more class="ui-button action-button journal-more" type="button"
        :disabled="loading" @click="load(true)">{{ text.more }}</button>
    </div>
  </dialog>
</template>
