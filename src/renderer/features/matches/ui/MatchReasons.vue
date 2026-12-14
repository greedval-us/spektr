<script setup lang="ts">
import { usePreferencesStore } from '../../../stores/preferences.ts';
import { computed, shallowRef, useId } from 'vue';
import type { Reason } from '../../../api/types.ts';
import { matchPreview } from '../../../config/workspace.js';
import { matchesText as text } from '../../../resources/matches.js';
import { rulesText } from '../../../resources/rules.js';

const props = defineProps<{ reasons: Reason[] }>();
const preferences = usePreferencesStore();
const listId = useId();
const size = matchPreview.reasonPageSize;
const limit = shallowRef<number>(size);
const visible = computed(() => props.reasons.slice(0, limit.value));
const remaining = computed(() => props.reasons.length - visible.value.length);

function toggle() {
  limit.value = remaining.value ? limit.value + size : size;
}
</script>

<template>
  <ul :id="listId" class="match-reasons">
    <li v-for="(reason, index) in visible" :key="index" class="match-reason">
      <span v-if="preferences.settings?.priorityColors?.[reason.priority]" class="priority-marker" aria-hidden="true"
        :style="{ backgroundColor: preferences.settings.priorityColors[reason.priority] }"></span>
      <span>{{ rulesText[reason.kind] }} · <strong><bdi>{{ reason.value }}</bdi></strong></span>
      <span class="match-rule-meta"> · {{ rulesText.priorityLabel(reason.priority) }} · <bdi>{{ reason.collection || rulesText.none }}</bdi></span>
      <span v-if="reason.matchedText && reason.matchedText !== reason.value" class="match-rule-note">
        {{ text.matched }} · <bdi>{{ reason.matchedText }}</bdi>
      </span>
      <span v-if="reason.comment" class="match-rule-note" dir="auto">{{ reason.comment }}</span>
    </li>
  </ul>
  <button v-if="reasons.length > size" type="button" class="ui-button match-action" data-more-reasons
    :aria-controls="listId" :aria-expanded="limit > size" @click="toggle">
    {{ remaining ? text.moreReasons(remaining) : text.collapseReasons }}
  </button>
  <button v-if="limit > size && remaining" type="button" class="ui-button match-action"
    :aria-controls="listId" @click="limit = size">{{ text.collapseReasons }}</button>
</template>
