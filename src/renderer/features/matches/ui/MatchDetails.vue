<script setup lang="ts">
import type { Observation } from '../../../api/types.ts';
import { formatMatchTime, matchesText as text } from '../../../resources/matches.js';
import { matchType } from '../matchType.ts';
import ReviewEditor from './ReviewEditor.vue';
import MatchReasons from './MatchReasons.vue';
import MatchMessage from './MatchMessage.vue';
import MatchLinks from './MatchLinks.vue';

defineProps<{ item: Observation; active: boolean }>();
const emit = defineEmits<{ saved: []; thread: [key: string] }>();
</script>

<template>
  <div class="match-details">
    <section>
      <h3>{{ text[matchType(item)] }}</h3>
      <MatchMessage :item="item" full />
      <MatchLinks v-if="active && (item.postUrl || item.commentUrl)" :key="item.id" :item="item" />
      <dl>
        <template v-if="item.chatTitle"><dt>Чат</dt><dd dir="auto">{{ item.chatTitle }}</dd></template>
        <template v-if="item.sender"><dt>{{ text.sender }}</dt><dd dir="auto">{{ item.sender }}</dd></template>
        <template v-if="item.senderId"><dt>ID автора</dt><dd>{{ item.senderId }}</dd></template>
        <template v-if="item.account"><dt>{{ text.session }}</dt><dd dir="auto">{{ item.account }}</dd></template>
        <dt>Опубликовано</dt><dd>{{ formatMatchTime(item.sentAt) }}</dd>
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
