<script setup lang="ts">
import { ref } from 'vue';
import type { Observation, ReviewInput } from '../../../api/types.ts';
import { useMatchesApi } from '../../../api/desktop.ts';
import { statuses, statusLabel } from '../review.ts';

const props = defineProps<{ item: Observation }>();
const emit = defineEmits<{ saved: []; thread: [key: string] }>();
const api = useMatchesApi();
const draft = ref<ReviewInput>();
const busy = ref(false);
const error = ref('');
async function save() {
  if (!draft.value || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api.saveReview({ ...draft.value });
    draft.value = undefined;
    emit('saved');
  } catch (cause) { error.value = (cause as Error).message; }
  finally { busy.value = false; }
}
</script>

<template>
  <div v-if="item.review?.entry" class="review">
    <span v-if="item.review.editedAt" class="field-hint">Изменено · {{ new Date(item.review.editedAt).toLocaleString('ru-RU') }}</span>
    <span v-if="item.review.previousMatch" class="field-hint">После правки совпадения нет. Показана предыдущая версия.</span>
    <details v-if="item.review.original"><summary>Исходный текст</summary><p dir="auto">{{ item.review.original }}</p></details>
    <span v-if="item.review.copies > 1">Наблюдений {{ item.review.copies }} · {{ item.review.accounts }}</span>
    <button v-if="item.review.thread && (item.kind === 'comment' || item.review.copies > 1)"
      class="ui-button match-action" type="button" @click="emit('thread', item.review.thread)">Показать ветку</button>
    <button v-if="!draft" class="ui-button match-action" type="button" @click="draft = { ...item.review.entry }">
      {{ item.review.entry.favorite ? '★ ' : '' }}{{ statusLabel(item.review.entry.status) }}
      {{ item.review.entry.tag }} · Изменить
    </button>
    <form v-else @submit.prevent="save">
      <select v-model="draft.status" class="ui-select" aria-label="Статус">
        <option v-for="(label, key) in statuses" :key="key" :value="key">{{ label }}</option>
      </select>
      <label><input v-model="draft.favorite" type="checkbox" /> В избранное</label>
      <input v-model="draft.tag" class="server-input" maxlength="80" placeholder="Метка" aria-label="Метка" />
      <textarea v-model="draft.note" aria-label="Заметка" class="server-input" maxlength="2000" placeholder="Личная заметка" />
      <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
      <div><button class="ui-button action-button" :disabled="busy">Сохранить</button>
        <button type="button" class="ui-button match-action" :disabled="busy" @click="draft = undefined; error = ''">Отмена</button></div>
    </form>
  </div>
</template>

<style scoped>
.review, form { display: grid; gap: 6px; margin-top: 6px; justify-items: start; }
form, form > :is(select, textarea, input) { width: 100%; min-width: 0; }
textarea { min-height: 5em; resize: vertical; }
summary { cursor: pointer; }
</style>
