<script setup lang="ts">
import type { Access } from '../../../api/types.ts';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import { pages } from '../../../resources/navigation.ts';
import MonitoringPanel from './MonitoringPanel.vue';

defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': [] }>();
</script>

<template>
  <section class="page" aria-labelledby="monitor-title">
    <h1 id="monitor-title" class="page-title">{{ pages.monitoring.label }}</h1>
    <div class="surface-panel workspace-panel">
      <MonitoringPanel v-if="access?.configured" />
      <ConnectionPrompt v-else-if="access && !restoring" :access="access" @connect="$emit('open-connection')" />
      <p v-else class="field-hint" role="status">Проверяем подключение…</p>
    </div>
  </section>
</template>
