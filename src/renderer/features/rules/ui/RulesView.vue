<script setup lang="ts">
import { ref } from 'vue';
import type { Access } from '../../../api/types.ts';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import SectionTabs from '../../../layout/SectionTabs.vue';
import { pages, ruleTabs, tabId, panelId, type RuleTab } from '../../../resources/navigation.ts';
import { queueText } from '../../../resources/targets.js';
import RulesPanel from './RulesPanel.vue';

defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': [] }>();
const tabs = Object.values(ruleTabs);
const tab = ref<RuleTab>(ruleTabs.entries.id);
</script>

<template>
  <section class="page workspace-page" aria-labelledby="rules-heading">
    <div class="page-header">
      <h1 id="rules-heading" class="page-title">{{ pages.rules.label }}</h1>
      <SectionTabs v-model="tab" :tabs="tabs" :id-prefix="pages.rules.id" :label="pages.rules.label" />
    </div>
    <div v-for="item in tabs" :key="item.id" :id="panelId(pages.rules.id, item.id)" role="tabpanel"
      :aria-labelledby="tabId(pages.rules.id, item.id)" :hidden="tab !== item.id">
      <div v-if="tab === item.id" class="surface-panel workspace-panel groups-panel">
        <RulesPanel v-if="access?.configured" :tab="item.id" />
        <ConnectionPrompt v-else-if="access && !restoring" :access="access"
          @connect="$emit('open-connection')" />
        <p v-else class="field-hint" role="status">{{ queueText.checking }}</p>
      </div>
    </div>
  </section>
</template>
