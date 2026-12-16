<script setup lang="ts">
import { ref } from 'vue';
import { useSettingsApi } from '../api/desktop.ts';

const settings = useSettingsApi();
const busy = ref(false);
const message = ref('');

async function check() {
  busy.value = true;
  message.value = 'Проверяем обновления на сервере…';
  try {
    message.value = (await settings.checkUpdate()).message;
  } catch {
    message.value = 'Не удалось проверить обновления.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="surface-panel" aria-labelledby="updates-title">
    <h2 id="updates-title" class="appearance-title">Обновление Spektr</h2>
    <button id="check-update" type="button" class="ui-button action-button" :disabled="busy" @click="check">Проверить обновления</button>
    <p v-if="message" class="field-hint" role="status">{{ message }}</p>
  </section>
</template>

<style scoped>
.appearance-title { margin-block-end: 8px; }
</style>
