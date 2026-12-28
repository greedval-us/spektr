<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { computed, provide, ref } from 'vue';
import type { Observation } from '../../../api/types.ts';
import { usePreferencesStore } from '../../../stores/preferences.ts';
import { matchTimestamp, matchesText as text } from '../../../resources/matches.js';
import { avatarInitials, avatarOriginKey, avatarTone } from '../avatarCache.ts';
import { matchAuthor } from '../authorProfile.ts';
import { matchType } from '../matchType.ts';
import AuthorCard from './AuthorCard.vue';
import ConversationAvatar from './ConversationAvatar.vue';
import ConversationView from './ConversationView.vue';
import MatchDetails from './MatchDetails.vue';
import MatchMessage from './MatchMessage.vue';

const props = defineProps<{ item: Observation; reading: boolean }>();
provide(avatarOriginKey, () => props.item);
const profile = ref(false);
const author = computed(() => matchAuthor(props.item));
const emit = defineEmits<{ read: [id: string, viewed: boolean]; saved: []; thread: [key: string] }>();
const readLabel = computed(() => props.reading ? 'Сохраняем…' : props.item.viewed ? 'Отметить непрочитанным' : 'Прочитать');
const preferences = usePreferencesStore();
const color = computed(() => preferences.settings?.priorityColors?.[props.item.priority]);
const timestamps = computed(() => [
  { key: 'time', label: 'Опубликовано', value: props.item.sentAt },
  { key: 'found', label: 'Найдено', value: props.item.detectedAt },
].map(time => ({ ...time, ...matchTimestamp(time.value) })));
const entry = computed(() => props.item.review?.entry);
const primary = computed(() => props.item.reasons.find(reason => reason.priority === props.item.priority)
  ?? props.item.reasons[0]);
// Keep an opened editor mounted while the row exists so its draft survives dismissal.
const conversation = ref(false);
const chatLabel = computed(() => props.item.kind === 'comment' ? 'Открыть обсуждение и чат группы' : 'Открыть переписку');
const opened = ref(false);
const visited = ref(false);
function showDetails() {
  conversation.value = false;
  visited.value = true;
  opened.value = true;
}
function selectRow() {
  if (window.getSelection()?.isCollapsed !== false) showDetails();
}
</script>

<template>
  <tr :data-match-id="item.id" class="match-row" :class="{ 'match-unread': item.viewed === false, 'match-open': opened, 'match-colored': !!color }"
    :style="color ? { '--priority-color': color } : undefined"
    @click="selectRow">
    <td class="match-source">
      <strong dir="auto" :title="item.chatTitle"><span v-if="entry?.favorite" class="match-star" aria-label="Избранное">★ </span>{{ item.chatTitle || '—' }}</strong>
      <button type="button" class="match-author" data-row-action="author" aria-haspopup="dialog"
        :aria-label="'Об авторе · ' + author.sender" @click.stop="profile = true">
        <span class="match-avatar" :data-tone="avatarTone(author.senderId || author.sender)">
          <ConversationAvatar :photo="author.avatarKey" :initials="avatarInitials(author.sender)" />
        </span>
        <small dir="auto" :title="author.sender">{{ author.sender }}</small>
      </button>
    </td>
    <td class="match-content">
      <small class="match-kind">
        {{ text[matchType(item)] }}<template v-if="item.review?.previousMatch"> · {{ text.previousMatch }}</template>
      </small>
      <MatchMessage :item="item" :full="false" />
    </td>
    <td class="match-rule">
      <div>
        <bdi :title="primary?.value">{{ primary?.value || '—' }}</bdi>
        <span v-if="item.reasons.length > 1" class="match-extra">+{{ item.reasons.length - 1 }}</span>
      </div>
      <small v-if="primary?.collection" dir="auto" :title="primary.collection">{{ primary.collection }}</small>
    </td>
    <td class="match-rank">
      <span class="match-score" :aria-label="'Приоритет ' + item.priority">{{ item.priority }}</span>
    </td>
    <td v-for="timestamp in timestamps" :key="timestamp.key" :class="'match-' + timestamp.key">
      <span class="time-label" :title="timestamp.label">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path v-if="timestamp.key === 'time'" d="M21 3 3 10l7 3 3 8 8-18ZM10 13 21 3" />
          <path v-else d="M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6" />
        </svg>
        <span>{{ timestamp.label }}</span>
      </span>
      <time :datetime="timestamp.value" :title="timestamp.label + ' · ' + timestamp.date + ' ' + timestamp.clock">
        <span>{{ timestamp.clock }}</span>
        <small>{{ timestamp.date }}</small>
      </time>
    </td>
    <td class="match-toggle">
      <button type="button" class="ui-button match-read" data-row-action="read" :title="readLabel"
        :aria-label="readLabel + ' · ' + (item.chatTitle || item.id)" :aria-busy="reading"
        :disabled="reading" @click.stop="emit('read', item.id, !item.viewed)">
        <ActionIcon :name="item.viewed ? 'readAll' : 'read'" />
      </button>
      <button type="button" class="ui-button match-chat" data-row-action="chat" aria-haspopup="dialog" :title="chatLabel"
        :aria-label="chatLabel + ' · ' + item.chatTitle" @click.stop="conversation = true">
        <ActionIcon name="chat" />
      </button>
      <button type="button" class="ui-button" data-row-action="primary" aria-haspopup="dialog" title="Подробнее"
        :aria-label="'Подробнее · ' + (item.chatTitle || item.id)" @click.stop="showDetails">
        <ActionIcon name="expand" />
      </button>
    </td>
  </tr>
  <Teleport to="body">
    <AuthorCard v-if="profile" v-model="profile" :message="author" />
    <ConversationView v-if="conversation" v-model="conversation" :capture="item.id" :account="item.account"
      :title="item.chatTitle" @details="showDetails" />
    <DetailDialog v-if="visited" :id="'match-details-' + item.id" v-model="opened" wide
      :title="item.chatTitle || 'Совпадение №' + item.id">
      <MatchDetails :item="item" :active="opened" @saved="emit('saved')" @thread="opened = false; emit('thread', $event)" />
    </DetailDialog>
  </Teleport>
</template>
