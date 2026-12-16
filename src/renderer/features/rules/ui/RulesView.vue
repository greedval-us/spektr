<script setup lang="ts">
import { ref } from 'vue';
import type { Access } from '../../../api/types.ts';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import { pages, ruleTabs, tabId, panelId, type RuleTab } from '../../../resources/navigation.ts';
import { queueText } from '../../../resources/targets.js';
import RulesPanel from './RulesPanel.vue';

defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': [] }>();
const tab = ref<RuleTab>(ruleTabs.entries.id);
</script>

<template>
  <section class="page workspace-page" aria-labelledby="rules-heading">
    <div class="page-header">
      <h1 id="rules-heading" class="page-title">{{ pages.rules.label }}</h1>
      <button v-if="access?.configured" class="ui-button action-button" type="button"
        :id="tabId(pages.rules.id, tab === ruleTabs.entries.id ? ruleTabs.collections.id : ruleTabs.entries.id)"
        @click="tab = tab === ruleTabs.entries.id ? ruleTabs.collections.id : ruleTabs.entries.id">
        <template v-if="tab === ruleTabs.entries.id">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="M2.5 8V6a2 2 0 0 1 2-2H10l2 2h7.5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V8Zm0 1h19" />
          </svg>
          {{ ruleTabs.collections.label }}
        </template>
        <template v-else><span class="disclosure-chevron page-previous" aria-hidden="true"></span>К записям</template>
      </button>
    </div>
    <div :id="panelId(pages.rules.id, tab)" :key="tab" class="surface-panel workspace-panel groups-panel">
      <RulesPanel v-if="access?.configured" :tab="tab" />
      <ConnectionPrompt v-else-if="access && !restoring" :access="access" @connect="$emit('open-connection')" />
      <p v-else class="field-hint" role="status">{{ queueText.checking }}</p>
    </div>
  </section>
</template>
