<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useSettingsApi } from '../api/desktop.ts';

const settings = useSettingsApi();
const supported = ref(true);
const enabled = ref(false);
const busy = ref(false);
const error = ref('');

async function update(value?: boolean) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const state = await settings.startup(value);
    supported.value = state.supported;
    enabled.value = state.enabled;
    if (value !== undefined && value !== state.enabled) {
      error.value = 'Windows не применила настройку. Проверьте раздел «Автозагрузка» в диспетчере задач.';
    }
  } catch {
    error.value = 'Не удалось проверить автозапуск Spektr в Windows.';
  } finally {
    busy.value = false;
  }
}

function toggle(event: Event) {
  const input = event.target as HTMLInputElement;
  const requested = input.checked;
  input.checked = enabled.value;
  void update(requested);
}

function refresh() { void update(); }
onMounted(() => {
  refresh();
  window.addEventListener('focus', refresh);
});
onUnmounted(() => window.removeEventListener('focus', refresh));
</script>

<template>
  <section class="surface-panel" aria-labelledby="startup-title">
    <h2 id="startup-title" class="appearance-title">Запуск и работа в фоне</h2>
    <label v-if="supported" class="startup-choice">
      <input id="windows-startup" type="checkbox" :checked="enabled" :disabled="busy"
        @change="toggle" />
      Запускать Spektr в трее при входе в Windows
    </label>
    <p class="field-hint">При закрытии окна Spektr остаётся в трее и продолжает получать уведомления.
      Для завершения работы выберите «Выйти» в меню значка.</p>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.startup-choice { display: flex; align-items: center; gap: 8px; margin-block: 10px 6px; cursor: pointer; }
</style>
