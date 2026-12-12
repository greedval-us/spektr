<script setup lang="ts">
import type { Collection } from '../../../api/types.ts';
import { rulesText as text } from '../../../resources/rules.js';
import GroupPagination from '../../../shared/GroupPagination.vue';
import { useDirectoryPage } from '../../../shared/directoryPage.ts';

const props = defineProps<{ items: Collection[]; busy: boolean }>();
const emit = defineEmits<{ edit: [item: Collection]; remove: [item: Collection] }>();
const { visible, search, large, page, hasNext, navigate } = useDirectoryPage(() => props.items);
</script>

<template>
  <input v-if="large" v-model="search" class="server-input" type="search" :aria-label="text.search" :placeholder="text.search" />
  <ul class="workspace-list">
    <li v-for="item in visible" :key="item.id" :data-collection-id="item.id">
      <strong>{{ item.name }}</strong>
      <div class="target-actions">
        <button type="button" class="ui-button target-text-action" data-collection-edit
          :disabled="busy" @click="emit('edit', item)">{{ text.rename }}</button>
        <button type="button" class="ui-button session-cleanup-button" data-collection-delete
          :disabled="busy" @click="emit('remove', item)">{{ text.remove }}</button>
      </div>
    </li>
  </ul>
  <p v-if="!visible.length" class="field-hint" role="status">{{ text.noResults }}</p>
  <GroupPagination scope="collections" :page="page" :has-next="hasNext" :busy="busy"
    :label="text.collectionNavigation" @navigate="navigate" />
</template>
