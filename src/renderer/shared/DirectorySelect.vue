<script setup lang="ts">
import FilterReset from './FilterReset.vue';
import SearchField from './SearchField.vue';
import { useId } from 'vue';
import { rulesText as text } from '../resources/rules.js';
import GroupPagination from './GroupPagination.vue';
import { useDirectoryPage, type DirectoryItem } from './directoryPage.ts';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ items: readonly DirectoryItem[]; label: string; id?: string; disabled?: boolean; resetLabel?: string }>();
const model = defineModel<string>({ required: true });
const generated = useId();
const { visible, page, search, large, hasNext, navigate } = useDirectoryPage(() => props.items, { selected: () => model.value });
</script>

<template>
  <div class="server-field">
    <label class="preference-label" :for="id ?? generated">{{ label }}</label>
    <SearchField v-if="large" v-model="search" :disabled="disabled"
      :aria-label="text.searchIn(label)" :placeholder="text.search" @keydown.enter.prevent />
    <select :id="id ?? generated" v-model="model" class="ui-select" :disabled="disabled" v-bind="$attrs"
      :class="{ filtered: resetLabel && model }" :title="visible.find(item => item.id === model)?.name ?? label">
      <slot />
      <option v-for="item in visible" :key="item.id" :value="item.id">{{ item.name }}</option>
    </select>
    <FilterReset v-if="resetLabel && model" :label="resetLabel" :disabled="disabled" @click="search = ''; model = ''" />
    <GroupPagination scope="directory" :page="page" :has-next="hasNext" :busy="!!disabled" :label="label" @navigate="navigate" />
  </div>
</template>
