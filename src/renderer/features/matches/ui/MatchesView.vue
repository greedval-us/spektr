<script setup lang="ts">
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import { pages } from '../../../resources/navigation.ts';
import { queueText } from '../../../resources/targets.js';
import MatchesPanel from './MatchesPanel.vue';
import type { Access } from '../../../api/types.ts';

defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': [] }>();
</script>

<template>
  <section class="page matches-page" aria-labelledby="matches-heading">
    <h1 id="matches-heading" class="page-title">{{ pages.matches.label }}</h1>
    <div class="surface-panel workspace-panel">
      <MatchesPanel v-if="access?.configured" />
      <ConnectionPrompt v-else-if="access && !restoring" :access="access" @connect="$emit('open-connection')" />
      <p v-else class="field-hint" role="status">{{ queueText.checking }}</p>
    </div>
  </section>
</template>
