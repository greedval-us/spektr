<script setup lang="ts">
import { nextTick } from 'vue';
import type { Access } from '../../../api/types.ts';
import { groupTabs, pages, tabId, panelId, type GroupTab } from '../../../resources/navigation.ts';
import { queueText } from '../../../resources/targets.js';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import SectionTabs from '../../../layout/SectionTabs.vue';
import TargetImport from './TargetImport.vue';
import TargetQueue from './TargetQueue.vue';

defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': []; 'open-sessions': [] }>();
const tabs = Object.values(groupTabs);
const active = defineModel<GroupTab>('tab', { required: true });

async function showQueue() {
  active.value = groupTabs.queue.id;
  await nextTick();
  document.getElementById(tabId(pages.groups.id, groupTabs.queue.id))?.focus();
}

async function openImport() {
  active.value = groupTabs.import.id;
  await nextTick();
  document.getElementById('target-reference')?.focus();
}
</script>

<template>
  <section class="page workspace-page" aria-labelledby="groups-heading">
    <div class="page-header">
      <h1 id="groups-heading" class="page-title">{{ pages.groups.label }}</h1>
      <SectionTabs v-if="access?.configured" v-model="active" :tabs="tabs" :id-prefix="pages.groups.id" :label="pages.groups.label" />
    </div>
    <div v-for="tab in tabs" :id="panelId(pages.groups.id, tab.id)" :key="tab.id"
      :hidden="active !== tab.id" :role="access?.configured ? 'tabpanel' : undefined" :aria-labelledby="access?.configured ? tabId(pages.groups.id, tab.id) : undefined">
      <div v-if="active === tab.id" class="surface-panel workspace-panel groups-panel">
        <template v-if="access?.configured">
          <TargetQueue v-if="tab.id === groupTabs.queue.id" @open-sessions="$emit('open-sessions')" @open-import="openImport" />
          <TargetImport v-else-if="tab.id === groupTabs.import.id" @show-queue="showQueue" />
        </template>
        <ConnectionPrompt v-else-if="access && !restoring" :access="access" @connect="$emit('open-connection')" />
        <p v-else class="field-hint" role="status">{{ queueText.checking }}</p>
      </div>
    </div>
  </section>
</template>
