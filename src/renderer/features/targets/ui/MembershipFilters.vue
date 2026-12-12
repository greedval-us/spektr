<script setup lang="ts">
import type { MembershipFilter } from '../useSessionTargetQuery.ts';
import { captureLimits } from '../../../../shared/config/capture.js';
import { captureText as text } from '../../../resources/capture.js';

const search = defineModel<string>('search', { required: true });
const filter = defineModel<MembershipFilter>('filter', { required: true });
</script>

<template>
  <div class="membership-tools">
    <input v-model="search" type="search" class="server-input" data-chat-search
      :aria-label="text.search" :placeholder="text.search" :maxlength="captureLimits.searchLength" />
    <select v-model="filter" class="ui-select" data-chat-filter :aria-label="text.filter">
      <option v-for="(label, value) in text.filters" :key="value" :value="value">{{ label }}</option>
    </select>
    <slot />
  </div>
</template>
