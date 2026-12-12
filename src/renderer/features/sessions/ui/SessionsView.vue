<script setup>
import { pages } from '../../../resources/navigation.js';
import { connectionText } from '../../../resources/settings.js';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import SessionPanel from './SessionPanel.vue';

defineProps({
  access: { type: Object, default: null },
  restoring: Boolean,
  pendingLogin: { type: Boolean, default: false },
});
defineEmits(['open-connection', 'login-opened', 'retry']);
</script>

<template>
  <section class="page workspace-page" aria-labelledby="workspace-heading">
    <h1 id="workspace-heading" class="page-title">{{ pages.sessions.label }}</h1>
    <p v-if="restoring && !access?.configured" class="field-hint" role="status">{{ connectionText.connecting }}</p>
    <SessionPanel v-else :authorized="!!access?.configured" :pending-login="pendingLogin"
      @request-login="$emit('open-connection', true)" @login-opened="$emit('login-opened')">
      <template #connection>
        <ConnectionPrompt v-if="access" :access="access" @retry="$emit('retry')" @connect="$emit('open-connection', false)" />
      </template>
    </SessionPanel>
  </section>
</template>
