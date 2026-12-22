<script setup lang="ts">
import { computed } from 'vue';
import GroupPagination from '../../../shared/GroupPagination.vue';
import { useDirectoryPage } from '../../../shared/directoryPage.ts';

const props = defineProps<{ items: readonly string[] }>();
const selected = defineModel<string[]>({ required: true });
const rows = computed(() => props.items.map(name => ({ id: name, name })));
const { visible, search, large, page, hasNext, navigate } = useDirectoryPage(() => rows.value);
</script>

<template>
  <fieldset id="matches-collection">
    <legend>Коллекции · {{ selected.length ? 'Выбрано ' + selected.length : 'Все' }}</legend>
    <div class="controls">
      <input v-if="large" v-model="search" class="server-input" type="search" placeholder="Поиск коллекций"
        aria-label="Поиск коллекций" @keydown.enter.prevent />
      <button v-if="selected.length" type="button" class="ui-button match-action" @click="selected = []">
        Снять выбор
      </button>
    </div>
    <div class="options">
      <label v-for="item in visible" :key="item.id">
        <input v-model="selected" type="checkbox" :value="item.id" />
        <bdi>{{ item.name }}</bdi>
      </label>
      <span v-if="!visible.length">Коллекции не найдены</span>
    </div>
    <GroupPagination scope="directory" :page="page" :has-next="hasNext" :busy="false"
      label="Коллекции" @navigate="navigate" />
  </fieldset>
</template>

<style scoped>
fieldset { min-width: 0; margin: 0; padding: 8px; border: 1px solid var(--line); border-radius: var(--radius-control); }
.controls, label { display: flex; align-items: center; gap: 6px; }
.controls:not(:empty) { margin-bottom: 6px; }
.controls input { min-width: 0; flex: 1; }
.options { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr)); gap: 6px; max-height: 9rem; overflow: auto; }
label { cursor: pointer; overflow-wrap: anywhere; }
input[type="checkbox"] { flex: none; accent-color: var(--accent); }
</style>
