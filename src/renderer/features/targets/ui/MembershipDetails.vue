<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef } from 'vue';
import type { DeleteTarget } from '../../../api/types.ts';
import type { RemovalResult } from '../stores/targetQueue.ts';
import { membershipKinds } from '../../../../shared/config/capture.js';
import { useSessionTargetsStore } from '../stores/sessionTargets.ts';
import { formatSyncedAt, membershipDetailsText as text, membershipText, publicChatLink } from '../../../resources/sessions.js';
import { queueText } from '../../../resources/targets.js';
import { captureText } from '../../../resources/capture.js';
import TargetDeleteDialog from './TargetDeleteDialog.vue';

type Departure = Extract<DeleteTarget, { expectedUserId: string }>;
const props = defineProps<{ accountName: string }>();
const emit = defineEmits<{ back: []; removed: [result: RemovalResult]; configure: [] }>();
const store = useSessionTargetsStore();
const title = useTemplateRef<HTMLElement>('title');
const departure = shallowRef<{ name: string; request: Departure } | null>(null);
const isOwner = computed(() => store.details?.source === 'live' && store.details?.role === 'owner');
const chat = computed(() => store.details?.membership ?? store.selectedChat);
const fields = computed(() => {
  const info = store.details;
  if (!chat.value) return [];
  const rows: [string, string | number][] = [
    [text.id, chat.value.chatId],
    [text.access, chat.value.username ? text.public : text.private],
  ];
  if (chat.value.username) rows.push([text.username, '@' + chat.value.username]);
  if (info) {
    rows.push([text.participants, info.participantCount ?? text.unavailable],
      [text.role, info.role && text.roles[info.role] || text.unavailable]);
    if (typeof info.forum === 'boolean') rows.push([text.forum, info.forum ? text.yes : text.no]);
    if (typeof info.verified === 'boolean') rows.push([text.verified, info.verified ? text.yes : text.no]);
  }
  return rows;
});
onMounted(() => title.value?.focus());

function confirmDeparture() {
  if (isOwner.value || !store.snapshotUserId || !chat.value) return;
  departure.value = {
    name: chat.value.title,
    request: { accountName: props.accountName, chatId: chat.value.chatId, expectedUserId: store.snapshotUserId },
  };
}

function removed(result: RemovalResult) {
  departure.value = null;
  emit('removed', result);
}
</script>

<template>
  <section v-if="chat && store.selectedChat" class="membership-detail" :data-membership-detail="chat.chatId" :aria-label="chat.title">
    <div class="membership-detail-actions">
      <button type="button" class="ui-button membership-back" data-membership-back @click="$emit('back')">
        <span class="disclosure-chevron" aria-hidden="true"></span>{{ text.back }}
      </button>
      <button type="button" class="ui-button action-button" :data-membership-leave="chat.chatId"
        :disabled="isOwner || !store.snapshotUserId" :title="isOwner ? queueText.owner : undefined" aria-haspopup="dialog"
        @click="confirmDeparture">{{ queueText.leave }}</button>
    </div>
    <p v-if="isOwner" class="field-hint">{{ queueText.owner }}</p>
    <p v-else-if="!store.snapshotUserId" class="field-hint">{{ queueText.missingIdentity }}</p>
    <p class="field-hint">{{ chat.kind === membershipKinds.channel ? membershipText.channel : membershipText.group }}</p>
    <h3 ref="title" tabindex="-1">{{ chat.title }}</h3>
    <div v-if="store.snapshotUserId" class="capture-actions capture-summary">
      <span>{{ store.selectedChat.paused ? captureText.paused : store.selectedChat.scenarioName || captureText.allRules }}</span>
      <button type="button" class="ui-button action-button" data-open-capture @click="emit('configure')">
        {{ captureText.configure }}
      </button>
    </div>
    <p v-if="store.detailsLoading" class="field-hint" role="status">{{ text.loading }}</p>
    <div v-if="store.detailsError" class="detail-failure">
      <p class="field-hint server-error" role="alert">{{ store.detailsError }}</p>
      <button data-membership-retry class="ui-button action-button" type="button"
        @click="store.openDetails(props.accountName, chat)">{{ text.retry }}</button>
    </div>
    <dl class="membership-fields">
      <div v-for="[label, value] in fields" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
      <div v-if="chat.username">
        <dt><label for="membership-link">{{ text.link }}</label></dt>
        <dd><input id="membership-link" type="text" :value="publicChatLink(chat.username)" readonly
          @focus="($event.currentTarget as HTMLInputElement).select()" /></dd>
      </div>
      <div v-if="store.details" class="membership-description">
        <dt>{{ text.description }}</dt>
        <dd>{{ (store.details.description ?? text.unavailable) || text.noDescription }}</dd>
      </div>
    </dl>
    <p v-if="store.details" class="membership-source field-hint" :data-membership-source="store.details.source">
      {{ text.source[store.details.source] }}<template v-if="store.details.updatedAt">
        · <time :datetime="store.details.updatedAt">{{ formatSyncedAt(store.details.updatedAt) }}</time>
      </template>
    </p>
    <TargetDeleteDialog v-if="departure" :name="departure.name" :account-name="departure.request.accountName"
      :request="departure.request" @close="departure = null" @complete="removed" />
  </section>
</template>
