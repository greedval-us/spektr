<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { computed, provide, ref, watch } from 'vue';
import type { Observation } from '../../../api/types.ts';
import { usePreferencesStore } from '../../../stores/preferences.ts';
import { matchTimestamp, matchesText as text } from '../../../resources/matches.js';
import { statusLabel } from '../review.ts';
import { avatarInitials, avatarOriginKey, avatarTone } from '../avatarCache.ts';
import { matchAuthor } from '../authorProfile.ts';
import AuthorCard from './AuthorCard.vue';
import ConversationAvatar from './ConversationAvatar.vue';
import ConversationView from './ConversationView.vue';
import MatchDetails from './MatchDetails.vue';
import MatchMessage from './MatchMessage.vue';

const props = defineProps<{ item: Observation }>();
provide(avatarOriginKey, () => props.item);
const profile = ref(false);
const author = computed(() => matchAuthor(props.item));
const emit = defineEmits<{ closed: [id: string]; saved: []; thread: [key: string] }>();
const preferences = usePreferencesStore();
const color = computed(() => preferences.settings?.priorityColors?.[props.item.priority]);
const timestamps = computed(() => [
  { key: 'found', label: 'Найдено', value: props.item.detectedAt },
  { key: 'time', label: 'Отправлено', value: props.item.sentAt },
].map(time => ({ ...time, ...matchTimestamp(time.value) })));
const entry = computed(() => props.item.review?.entry);
const primary = computed(() => props.item.reasons.find(reason => reason.priority === props.item.priority)
  ?? props.item.reasons[0]);
// Keep an opened editor mounted while the row exists so its draft survives dismissal.
const conversation = ref(false);
const opened = ref(false);
const visited = ref(false);
watch(opened, value => {
  if (!value) emit('closed', props.item.id);
});
function showDetails() {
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
    <td v-for="timestamp in timestamps" :key="timestamp.key" :class="'match-' + timestamp.key">
      <time :datetime="timestamp.value">
        <span class="time-label">{{ timestamp.label }}</span>
        <span>{{ timestamp.clock }}</span>
        <small>{{ timestamp.date }}</small>
      </time>
    </td>
    <td class="match-source">
      <strong dir="auto" :title="item.chatTitle">{{ item.chatTitle || '—' }}</strong>
      <button type="button" class="match-author" aria-haspopup="dialog"
        :aria-label="'Об авторе · ' + author.sender" @click.stop="profile = true">
        <span class="match-avatar" :data-tone="avatarTone(author.senderId || author.sender)">
          <ConversationAvatar :photo="author.avatarKey" :initials="avatarInitials(author.sender)" />
        </span>
        <small dir="auto" :title="author.sender">{{ author.sender }}</small>
      </button>
      <button type="button" class="ui-button match-action" aria-haspopup="dialog"
        @click.stop="conversation = true">К сообщению</button>
    </td>
    <td class="match-content">
      <MatchMessage :item="item" :full="false" />
    </td>
    <td class="match-rule">
      <div>
        <bdi :title="primary?.value">{{ primary?.value || '—' }}</bdi>
        <span v-if="item.reasons.length > 1" class="match-extra">+{{ item.reasons.length - 1 }}</span>
      </div>
      <small v-if="primary?.collection" dir="auto">{{ primary.collection }}</small>
    </td>
    <td class="match-rank">
      <span class="match-score" :aria-label="'Приоритет ' + item.priority">{{ item.priority }}</span>
    </td>
    <td class="match-state">
      <span v-if="entry" :title="entry.tag"><span v-if="entry.favorite" aria-label="Избранное">★ </span>{{ statusLabel(entry.status) }}</span>
      <small>{{ item.review?.previousMatch ? 'До правки' : text[item.kind] }}</small>
    </td>
    <td class="match-toggle">
      <button type="button" class="ui-button" aria-haspopup="dialog" title="Подробнее"
        :aria-label="'Подробнее · ' + (item.chatTitle || item.id)" @click.stop="showDetails">
        <ActionIcon name="expand" />
      </button>
    </td>
  </tr>
  <Teleport to="body">
    <AuthorCard v-if="profile" v-model="profile" :message="author" />
    <DetailDialog v-if="conversation" v-model="conversation" wide :title="item.chatTitle || 'Переписка'">
      <ConversationView :capture="item.id" :account="item.account" />
    </DetailDialog>
    <DetailDialog v-if="visited" :id="'match-details-' + item.id" v-model="opened" wide
      :title="item.chatTitle || 'Совпадение №' + item.id">
      <MatchDetails :item="item" @saved="emit('saved')" @thread="opened = false; emit('thread', $event)" />
    </DetailDialog>
  </Teleport>
</template>
