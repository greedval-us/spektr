<script setup lang="ts">
import SearchField from '../../../shared/SearchField.vue';
import { navigateRows } from '../../../shared/rowNavigation.ts';
import type { Collection } from '../../../api/types.ts';
import { rulesText as text } from '../../../resources/rules.js';
import CatalogActions from './CatalogActions.vue';
import ExpandableText from '../../../shared/ExpandableText.vue';
import GroupPagination from '../../../shared/GroupPagination.vue';
import { useDirectoryPage } from '../../../shared/directoryPage.ts';

const props = defineProps<{ items: Collection[]; busy: boolean }>();
const emit = defineEmits<{ edit: [item: Collection]; remove: [item: Collection] }>();
const { visible, search, large, page, hasNext, navigate } = useDirectoryPage(() => props.items);
</script>

<template>
  <SearchField v-if="large" v-model="search" :aria-label="text.search" :placeholder="text.search" />
  <ul :key="page" :aria-label="text.collectionNavigation" class="workspace-list result-pane catalog-list" @keydown="navigateRows">
    <li v-for="item in visible" :key="item.id" :data-collection-id="item.id">
      <ExpandableText class="rule-value" :text="item.name" />
      <CatalogActions kind="collection" :name="item.name" :busy="busy"
        @edit="emit('edit', item)" @remove="emit('remove', item)" />
    </li>
  </ul>
  <p v-if="!visible.length" class="field-hint" role="status">{{ text.noResults }}</p>
  <GroupPagination scope="collections" :page="page" :has-next="hasNext" :busy="busy"
    :label="text.collectionNavigation" @navigate="navigate" />
</template>
