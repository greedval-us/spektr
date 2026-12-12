<script setup lang="ts">
import { ref } from 'vue';
import type { Access } from '../../../api/types.ts';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import SectionTabs from '../../../layout/SectionTabs.vue';
import { pages } from '../../../resources/navigation.js';
import { ruleTabs } from '../../../resources/rules.js';
import { queueText } from '../../../resources/targets.js';
import RulesPanel from './RulesPanel.vue';

defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': [] }>();
const tab = ref('entries');
</script>

<template>
  <section class="page workspace-page" aria-labelledby="rules-heading">
    <h1 id="rules-heading" class="page-title">{{ pages.rules.label }}</h1>
    <SectionTabs v-model="tab" :tabs="ruleTabs" id-prefix="rules" :label="pages.rules.label" />
    <div v-for="item in ruleTabs" :key="item.id" :id="'rules-panel-' + item.id" role="tabpanel"
      :aria-labelledby="'rules-tab-' + item.id" :hidden="tab !== item.id">
      <div v-if="tab === item.id" class="surface-panel workspace-panel groups-panel">
        <RulesPanel v-if="access?.configured" :tab="item.id" />
        <ConnectionPrompt v-else-if="access && !restoring" :access="access"
          @connect="$emit('open-connection')" />
        <p v-else class="field-hint" role="status">{{ queueText.checking }}</p>
      </div>
    </div>
  </section>
</template>
