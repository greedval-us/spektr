<script setup lang="ts">
import { toRef } from 'vue';
import type { Observation } from '../../../api/types.ts';
import { matchesText as text } from '../../../resources/matches.js';
import { useMatchBody } from '../useMatchBody.ts';

const props = defineProps<{ item: Observation; full: boolean }>();
const body = useMatchBody(() => props.item, toRef(props, 'full'));
</script>

<template>
  <p class="match-body" :class="{ 'match-preview': !full }" dir="auto">
    <template v-if="!item.text">{{ text.noText }}</template>
    <template v-for="(part, index) in body.parts" :key="index">
      <mark v-if="part.marked">{{ part.text }}</mark><template v-else>{{ part.text }}</template>
    </template>
  </p>
</template>
