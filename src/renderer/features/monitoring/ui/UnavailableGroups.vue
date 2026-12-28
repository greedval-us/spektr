<script setup lang="ts">
import DetailDialog from '../../../shared/DetailDialog.vue';
import GroupPagination from '../../../shared/GroupPagination.vue';
import SearchField from '../../../shared/SearchField.vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import { accessFilters } from '../../../resources/groupAccess.ts';
import { unavailablePageSize as size } from '../../../config/workspace.js';
import { accessRowKey, useUnavailableGroups } from '../useUnavailableGroups.ts';
import UnavailableGroupRow from './UnavailableGroupRow.vue';

const visible = defineModel<boolean>({ required: true });
const { page, offset, filter, search, busy, stale, error, notice, refresh, command } = useUnavailableGroups();
</script>

<template>
  <DetailDialog v-model="visible" title="Недоступные группы" wide>
    <form class="access-tools" @submit.prevent="refresh()">
      <SearchField v-model="search" maxlength="120" aria-label="Поиск недоступной группы" placeholder="Сессия, название или ID чата" />
      <select v-model="filter" class="ui-select" :class="{ filtered: filter !== 'all' }" aria-label="Состояние доступа">
        <option v-for="(label, code) in accessFilters" :key="code" :value="code">{{ label }}</option>
      </select>
      <button class="ui-button tool-icon" type="submit" title="Обновить" aria-label="Обновить" :disabled="busy">
        <ActionIcon name="refresh" />
      </button>
    </form>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="!page && busy" role="status">Загружаем группы…</p>
    <template v-if="page">
      <div class="access-summary">
        <span class="field-hint" role="status">{{ page.total ? 'Групп · ' + page.total : 'Нет групп с такими условиями.' }}</span>
        <GroupPagination scope="access" label="Страницы недоступных групп" :page="offset / size + 1"
          :has-next="offset + page.unavailableGroups.length < page.total" :busy="busy || stale"
          @navigate="refresh(offset + ($event === 'next' ? size : -size))" />
      </div>
      <UnavailableGroupRow v-for="group in page.unavailableGroups" :key="accessRowKey(group)"
        :row="group" :busy="busy || stale || !!error" @command="command(group, $event)" />
    </template>
  </DetailDialog>
</template>
