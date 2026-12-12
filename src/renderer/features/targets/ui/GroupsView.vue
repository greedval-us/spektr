<script setup lang="ts">
import { nextTick } from 'vue';
import type { Access } from '../../../api/types.ts';
import { pages } from '../../../resources/navigation.js';
import { groupTabs as tabs, queueText } from '../../../resources/targets.js';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import SectionTabs from '../../../layout/SectionTabs.vue';
import TargetImport from './TargetImport.vue';
import TargetQueue from './TargetQueue.vue';

defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': []; 'open-sessions': [] }>();
const active = defineModel<string>('tab', { required: true });

async function showQueue() {
  active.value = 'queue';
  await nextTick();
  document.getElementById('groups-tab-queue')?.focus();
}

async function openImport() {
  active.value = 'import';
  await nextTick();
  document.getElementById('target-reference')?.focus();
}
</script>

<template>
  <section class="page workspace-page" aria-labelledby="groups-heading">
    <h1 id="groups-heading" class="page-title">{{ pages.groups.label }}</h1>
    <SectionTabs v-model="active" :tabs="tabs" id-prefix="groups" :label="pages.groups.label" />
    <div v-for="tab in tabs" :id="'groups-panel-' + tab.id" :key="tab.id"
      :hidden="active !== tab.id" role="tabpanel" :aria-labelledby="'groups-tab-' + tab.id">
      <div v-if="active === tab.id" class="surface-panel workspace-panel groups-panel">
        <template v-if="access?.configured">
          <TargetQueue v-if="tab.id === 'queue'" @open-sessions="$emit('open-sessions')" @open-import="openImport" />
          <TargetImport v-else @show-queue="showQueue" />
        </template>
        <ConnectionPrompt v-else-if="access && !restoring" :access="access" @connect="$emit('open-connection')" />
        <p v-else class="field-hint" role="status">{{ queueText.checking }}</p>
      </div>
    </div>
  </section>
</template>
