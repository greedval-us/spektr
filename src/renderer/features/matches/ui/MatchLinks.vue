<script setup lang="ts">
import { computed } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import type { Observation } from '../../../api/types.ts';
import { matchesText as text } from '../../../resources/matches.js';
import { useMatchLink } from '../useMatchLink.ts';
import { matchType } from '../matchType.ts';

const props = defineProps<{ item: Observation }>();
const primary = computed(() => {
  const type = matchType(props.item);
  return type === 'comment' || type === 'post' ? 'post' : 'message';
});
const { pending, error, open } = useMatchLink(useMatchesApi(), props.item.id);
</script>

<template>
  <div class="match-links">
    <button v-if="item.postUrl" class="ui-button match-action" type="button" data-match-link="post"
      :disabled="!!pending" @click="open(primary)">{{ primary === 'post' ? text.openPost : text.openMessage }}</button>
    <button v-if="item.commentUrl" class="ui-button match-action" type="button" data-match-link="comment"
      :disabled="!!pending" @click="open('comment')">{{ text.openComment }}</button>
    <span v-if="pending" class="field-hint" role="status">
      {{ text.checking[pending] }}
    </span>
  </div>
  <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
</template>
