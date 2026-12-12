<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Observation } from '../api/types.ts';
import { useMatchesApi } from '../api/desktop.ts';
import { formatMatchTime, matchesText as text } from '../resources/matches.js';
import MatchReasons from './MatchReasons.vue';
import { matchBody } from './matchHighlights.js';

const api = useMatchesApi();
const props = defineProps<{ item: Observation }>();
const expanded = ref(false);
const openError = ref('');
const body = computed(() => matchBody(props.item.text || '', props.item.reasons));
const parts = computed(() => expanded.value ? body.value.full : body.value.preview);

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
  <tr :data-match-id="item.id">
    <td class="match-source">
      <time :datetime="item.sentAt">{{ formatMatchTime(item.sentAt) }}</time>
      <strong v-if="item.chatTitle" dir="auto">{{ item.chatTitle }}</strong>
      <span v-if="item.sender">{{ text.sender }} · <bdi>{{ item.sender }}</bdi></span>
      <span v-if="item.account">{{ text.session }} · <bdi>{{ item.account }}</bdi></span>
    </td>
    <td>
      <span class="match-kind">{{ text[item.kind] }}</span>
      <p :id="'match-body-' + item.id" class="match-body" dir="auto">
        <template v-if="!item.text">{{ text.noText }}</template>
        <template v-for="(part, index) in parts" :key="index">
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
      <MatchReasons :reasons="item.reasons" />
    </td>
  </tr>
</template>
