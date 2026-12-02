<script setup>
import { computed, onMounted, ref } from 'vue';

const database = ref(null);
const pending = ref(true);
const error = ref('');

const status = computed(() => database.value?.status ?? 'loading');
const titles = {
  loading: 'Проверяем базу…',
  none: 'Не выбрана',
  missing: 'Файл базы не найден',
  unavailable: 'База недоступна',
};
const locationTitle = computed(() => status.value === 'ready'
  ? database.value.path.split(/[\\/]/).pop()
  : titles[status.value]);

onMounted(async () => {
  try {
    database.value = await window.spektrDatabase.read();
  } catch {
    database.value = { status: 'unavailable', path: null };
    error.value = 'Не удалось прочитать расположение базы.';
  } finally {
    pending.value = false;
  }
});

async function choose(action) {
  if (pending.value) return;
  pending.value = true;
  error.value = '';
  try {
    database.value = await window.spektrDatabase[action]();
  } catch (cause) {
    error.value = cause?.message || 'Не удалось выбрать базу. Повторите попытку.';
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section class="surface-panel database-preferences" aria-labelledby="database-title">
    <h2 id="database-title" class="appearance-title">База данных</h2>
    <div class="database-location" :data-database-status="status" role="status">
      <svg class="database-icon" width="34" height="34" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <ellipse cx="12" cy="5.5" rx="7.4" ry="3.1" />
        <path d="M4.6 5.5v6.3c0 1.7 3.3 3.1 7.4 3.1s7.4-1.4 7.4-3.1V5.5M4.6 11.8v6.4c0 1.7 3.3 3.1 7.4 3.1s7.4-1.4 7.4-3.1v-6.4" />
      </svg>
      <div>
        <p class="database-name">{{ locationTitle }}</p>
        <p v-if="database?.path" class="field-hint database-path">{{ database.path }}</p>
        <p v-if="status === 'missing' || status === 'unavailable'" class="field-hint">
          Выберите файл в доступной папке или создайте новую базу.
        </p>
      </div>
    </div>
    <div class="database-actions">
      <button type="button" class="ui-button action-button" :class="{ 'action-primary': status !== 'none' }"
        data-database-action="open" :disabled="pending" aria-label="Выбрать базу" @click="choose('open')">
        <span>Выбрать<span class="database-action-object"> базу</span>…</span>
      </button>
      <button type="button" class="ui-button action-button" :class="{ 'action-primary': status === 'none' }"
        data-database-action="create" :disabled="pending" aria-label="Создать базу" @click="choose('create')">
        <span>Создать<span class="database-action-object"> базу</span>…</span>
      </button>
    </div>
    <p v-if="error" class="field-hint database-error" role="alert">{{ error }}</p>
  </section>
</template>
