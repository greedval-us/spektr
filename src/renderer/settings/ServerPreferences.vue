<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import { DEFAULT_SERVER_IP, MIN_PORT, MAX_PORT, requiresTls } from '../../shared/config/network.js';
import { serverFormText as text, serverStatusText } from '../resources/settings.js';
import { useConnectionStore } from '../stores/connection.ts';
import { useServerEndpointStore } from '../stores/serverEndpoint.ts';
import { useServerForm } from './useServerForm.js';

defineProps<{ returnLabel?: string }>();
defineEmits<{ return: [] }>();
const advanced = useTemplateRef('advanced');
function revealAdvanced() {
  if (advanced.value) advanced.value.open = true;
}
const connection = useConnectionStore();
const server = useServerEndpointStore();
const { ip, port, grpcPort, tls, sameEndpoint, status, submit } = useServerForm();
onMounted(server.read);
</script>

<template>
  <section class="surface-panel server-preferences" aria-labelledby="server-title">
    <h2 id="server-title" class="appearance-title">{{ text.title }}</h2>
    <form class="server-form" @submit.prevent="submit">
      <div class="server-fields">
        <div class="preference-row">
          <label for="server-ip" class="preference-label">{{ text.address }}</label>
          <input id="server-ip" v-model.trim="ip" class="server-input" type="text"
            :placeholder="DEFAULT_SERVER_IP" autocomplete="off" autocapitalize="off"
            :spellcheck="false" required :disabled="!!server.pending" />
        </div>
        <div class="preference-row">
          <label for="server-port" class="preference-label">{{ text.port }}</label>
          <input id="server-port" v-model.number="port" class="server-input" type="number"
            :min="MIN_PORT" :max="MAX_PORT" required :disabled="!!server.pending" />
        </div>
      </div>
      <details ref="advanced" id="server-advanced" class="server-advanced">
        <summary>{{ text.advanced }}</summary>
        <div class="server-advanced-fields">
          <label class="server-field">{{ text.grpcPort }}
            <input id="grpc-port" @invalid="revealAdvanced" v-model.number="grpcPort" class="server-input" type="number"
              :min="MIN_PORT" :max="MAX_PORT" required :disabled="!!server.pending" />
          </label>
          <label class="workspace-checkbox"><input v-model="tls" type="checkbox" :disabled="!!server.pending || requiresTls(ip)" />
            {{ text.tls }}</label>
        </div>
      </details>
      <div class="server-actions">
        <button class="ui-button action-button action-primary" type="submit"
          data-server-action="connect" :disabled="!!server.pending">
          {{ sameEndpoint ? text.check : text.connect }}
        </button>
        <button v-if="server.health?.endpoint" class="ui-button action-button" type="button"
          data-server-action="disconnect" :disabled="!!server.pending" @click="server.disconnect()">
          {{ text.disconnect }}
        </button>
      </div>
    </form>
    <div class="server-status" role="status" :data-server-status="status">
      <p v-if="connection.access?.configured && sameEndpoint && status === 'connected'">{{ text.connected }}</p>
      <p v-else>{{ serverStatusText[status] }}</p>
      <p v-if="connection.access?.approvalCode && sameEndpoint" id="device-code">{{ text.approval }} <strong>{{ connection.access.approvalCode }}</strong></p>
      <p v-else-if="connection.access?.restoreError && !connection.access.configured && sameEndpoint">{{ connection.access.restoreError }}</p>
    </div>
    <p v-if="server.error" class="field-hint server-error" role="alert">{{ server.error }}</p>
    <div v-if="connection.access?.configured && sameEndpoint && returnLabel" class="server-actions">
      <button id="server-connected" type="button" class="ui-button action-button" @click="$emit('return')">{{ returnLabel }}</button>
    </div>
  </section>
</template>
