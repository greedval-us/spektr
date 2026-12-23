<script setup lang="ts">
import { useTemplateRef } from 'vue';
import FilterReset from '../../../shared/FilterReset.vue';
import SearchField from '../../../shared/SearchField.vue';
import type { MembershipFilter } from '../useSessionTargetQuery.ts';
import { captureLimits } from '../../../../shared/config/capture.js';
import { captureText as text } from '../../../resources/capture.js';

const search = defineModel<string>('search', { required: true });
const filter = defineModel<MembershipFilter>('filter', { required: true });
const field = useTemplateRef('field');
function reset() {
  filter.value = '';
  search.value = '';
  field.value?.focus();
}
</script>

<template>
  <div class="membership-tools">
    <div class="membership-search">
      <SearchField ref="field" v-model="search" data-chat-search
        :aria-label="text.search" :placeholder="text.search" :maxlength="captureLimits.searchLength" />
      <FilterReset v-if="filter && search" :label="text.reset" @click="reset" />
    </div>
    <select v-model="filter" class="ui-select" :class="{ filtered: filter }" :title="text.filters[filter]" data-chat-filter :aria-label="text.filter">
      <option v-for="(label, value) in text.filters" :key="value" :value="value">{{ label }}</option>
    </select>
    <slot />
  </div>
</template>
