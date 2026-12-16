<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Observation } from '../../../api/types.ts';
import { usePreferencesStore } from '../../../stores/preferences.ts';
import { matchTimestamp, matchesText as text } from '../../../resources/matches.js';
import { statusLabel } from '../review.ts';
import MatchDetails from './MatchDetails.vue';
import MatchMessage from './MatchMessage.vue';

const props = defineProps<{ item: Observation }>();
const emit = defineEmits<{ saved: []; thread: [key: string] }>();
const preferences = usePreferencesStore();
const color = computed(() => preferences.settings?.priorityColors?.[props.item.priority]);
const timestamp = computed(() => matchTimestamp(props.item.sentAt));
const entry = computed(() => props.item.review?.entry);
const primary = computed(() => props.item.reasons.find(reason => reason.priority === props.item.priority)
  ?? props.item.reasons[0]);
const expanded = ref(false);
const opened = ref(false);

function toggle() {
  opened.value = true;
  expanded.value = !expanded.value;
}

function selectRow() {
  if (window.getSelection()?.isCollapsed !== false) toggle();
}
</script>

<template>
  <tr :data-match-id="item.id" class="match-row" :class="{ 'match-unread': item.viewed === false, 'match-open': expanded, 'match-colored': !!color }"
    :style="color ? { '--priority-color': color } : undefined"
    @click="selectRow">
    <td class="match-time">
      <time :datetime="item.sentAt">
        <span>{{ timestamp.clock }}</span>
        <small>{{ timestamp.date }}</small>
      </time>
    </td>
    <td class="match-source">
      <strong dir="auto" :title="item.chatTitle">{{ item.chatTitle || '—' }}</strong>
      <small dir="auto" :title="item.sender">{{ item.sender || item.senderId || '—' }}</small>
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
      <button type="button" class="ui-button" :aria-expanded="expanded" :aria-controls="'match-details-' + item.id"
        :aria-label="(expanded ? 'Свернуть' : 'Подробнее') + ' · ' + (item.chatTitle || item.id)" @click.stop="toggle">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </td>
  </tr>
  <tr v-show="expanded" :id="'match-details-' + item.id" class="match-detail-row">
    <td colspan="7">
      <MatchDetails v-if="opened" :item="item" @saved="emit('saved')" @thread="emit('thread', $event)" />
    </td>
  </tr>
</template>
