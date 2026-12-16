<script setup lang="ts">
import { ref } from 'vue';
import type { Observation } from '../../../api/types.ts';
import { useMatchesApi } from '../../../api/desktop.ts';
import { formatMatchTime, matchesText as text } from '../../../resources/matches.js';
import ReviewEditor from './ReviewEditor.vue';
import MatchReasons from './MatchReasons.vue';
import MatchMessage from './MatchMessage.vue';

defineProps<{ item: Observation }>();
const emit = defineEmits<{ saved: []; thread: [key: string] }>();
const api = useMatchesApi();
const openError = ref('');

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
  <div class="match-details">
    <section>
      <h3>{{ text[item.kind] }}</h3>
      <MatchMessage :item="item" full />
      <div v-if="item.postUrl || item.commentUrl" class="match-links">
        <button v-if="item.postUrl" class="ui-button match-action" type="button" data-match-link="post"
          @click="openLink(item.postUrl)">{{ text.post }}</button>
        <button v-if="item.commentUrl" class="ui-button match-action" type="button" data-match-link="comment"
          @click="openLink(item.commentUrl)">{{ text.openComment }}</button>
      </div>
      <p v-if="openError" class="field-hint server-error" role="alert">{{ openError }}</p>
      <dl>
        <template v-if="item.chatTitle"><dt>Чат</dt><dd dir="auto">{{ item.chatTitle }}</dd></template>
        <template v-if="item.sender"><dt>{{ text.sender }}</dt><dd dir="auto">{{ item.sender }}</dd></template>
        <template v-if="item.senderId"><dt>ID автора</dt><dd>{{ item.senderId }}</dd></template>
        <template v-if="item.account"><dt>{{ text.session }}</dt><dd dir="auto">{{ item.account }}</dd></template>
        <dt>Отправлено</dt><dd>{{ formatMatchTime(item.sentAt) }}</dd>
        <template v-if="item.detectedAt"><dt>Обнаружено</dt><dd>{{ formatMatchTime(item.detectedAt) }}</dd></template>
      </dl>
    </section>
    <section>
      <h3>{{ text.reasons }} ({{ item.reasons.length }})</h3>
      <MatchReasons :reasons="item.reasons" />
      <ReviewEditor :item="item" @saved="emit('saved')" @thread="emit('thread', $event)" />
    </section>
  </div>
</template>
