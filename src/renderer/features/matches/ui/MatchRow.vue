<script setup lang="ts">
import { usePreferencesStore } from '../../../stores/preferences.ts';
import { computed, ref } from 'vue';
import type { Observation } from '../../../api/types.ts';
import { useMatchesApi } from '../../../api/desktop.ts';
import { formatMatchTime, matchesText as text } from '../../../resources/matches.js';
import ReviewEditor from './ReviewEditor.vue';
import MatchReasons from './MatchReasons.vue';
import { useMatchBody } from '../useMatchBody.ts';

const emit = defineEmits<{ saved: []; thread: [key: string] }>();
const api = useMatchesApi();
const props = defineProps<{ item: Observation }>();
const preferences = usePreferencesStore();
const color = computed(() => preferences.settings?.priorityColors?.[props.item.priority]);
const expanded = ref(false);
const openError = ref('');
const body = useMatchBody(() => props.item, expanded);

async function openLink(url: string) {
  openError.value = '';
  try {
    await api.openTelegramLink(url);
  } catch (cause) {
    openError.value = cause instanceof Error ? cause.message : text.openFailed;
  }
}
</script>

<template>
  <tr :data-match-id="item.id" :style="color ? { '--priority-color': color } : undefined" :class="{ 'match-unread': item.viewed === false, 'match-colored': !!color }">
    <td class="match-source">
      <time :datetime="item.sentAt">{{ formatMatchTime(item.sentAt) }}</time>
      <span v-if="item.detectedAt">Обнаружено · <time :datetime="item.detectedAt">{{ formatMatchTime(item.detectedAt) }}</time></span>
      <strong v-if="item.chatTitle" dir="auto">{{ item.chatTitle }}</strong>
      <span v-if="item.sender">{{ text.sender }} · <bdi>{{ item.sender }}</bdi></span>
      <span v-if="item.senderId && item.sender !== item.senderId">ID · {{ item.senderId }}</span>
      <span v-if="item.account">{{ text.session }} · <bdi>{{ item.account }}</bdi></span>
    </td>
    <td>
      <span class="match-kind">{{ text[item.kind] }}</span>
      <p :id="'match-body-' + item.id" class="match-body" dir="auto">
        <template v-if="!item.text">{{ text.noText }}</template>
        <template v-for="(part, index) in body.parts" :key="index">
          <mark v-if="part.marked">{{ part.text }}</mark><template v-else>{{ part.text }}</template>
        </template>
      </p>
      <button v-if="body.truncated" class="ui-button match-action" type="button" :aria-expanded="expanded"
        :aria-controls="'match-body-' + item.id" @click="expanded = !expanded">{{ expanded ? text.collapse : text.expand }}</button>
      <div v-if="item.postUrl || item.commentUrl" class="match-links">
        <button v-if="item.postUrl" class="ui-button match-action" type="button" data-match-link="post"
          @click="openLink(item.postUrl)">{{ text.post }}</button>
        <button v-if="item.commentUrl" class="ui-button match-action" type="button" data-match-link="comment"
          @click="openLink(item.commentUrl)">{{ text.openComment }}</button>
      </div>
      <p v-if="openError" class="field-hint server-error" role="alert">{{ openError }}</p>
    </td>
    <td>
      <span class="match-mobile-heading">{{ text.reasons }}</span>
      <span class="match-summary">Приоритет {{ item.priority }} · Правил {{ item.reasons.length }}</span>
      <MatchReasons :reasons="item.reasons" />
      <ReviewEditor :item="item" @saved="emit('saved')" @thread="emit('thread', $event)" />
    </td>
  </tr>
</template>
