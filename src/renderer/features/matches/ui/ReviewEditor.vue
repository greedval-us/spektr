<script setup lang="ts">
import FormTextarea from '../../../shared/FormTextarea.vue';
import { nextTick, ref, useTemplateRef } from 'vue';
import type { Observation, ReviewInput } from '../../../api/types.ts';
import { useMatchesApi } from '../../../api/desktop.ts';

const props = defineProps<{ item: Observation }>();
const emit = defineEmits<{ saved: []; thread: [key: string] }>();
const api = useMatchesApi();
const draft = ref<ReviewInput>();
const busy = ref(false);
const error = ref('');
const tag = useTemplateRef('tag');
function startEditing() {
  if (!props.item.review?.entry) return;
  draft.value = { ...props.item.review.entry };
  void nextTick(() => tag.value?.focus());
}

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
    <template v-if="!draft">
      <span v-if="item.review.entry.favorite">★ В избранном</span>
      <strong v-if="item.review.entry.tag">{{ item.review.entry.tag }}</strong>
      <p v-if="item.review.entry.note" dir="auto">{{ item.review.entry.note }}</p>
      <button class="ui-button match-action" type="button" @click="startEditing">
        {{ item.review.entry.favorite || item.review.entry.tag || item.review.entry.note ? 'Изменить' : 'Избранное и заметки' }}
      </button>
    </template>
    <form v-else @submit.prevent="save">
      <label class="workspace-checkbox"><input :disabled="busy" v-model="draft.favorite" type="checkbox" /> В избранное</label>
      <input ref="tag" :disabled="busy" v-model="draft.tag" class="server-input" maxlength="80" placeholder="Метка" aria-label="Метка" />
      <FormTextarea :disabled="busy" v-model="draft.note" aria-label="Заметка" class="server-input" maxlength="2000" placeholder="Личная заметка" />
      <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
      <div class="server-actions"><button type="submit" class="ui-button action-button action-primary" :disabled="busy">Сохранить</button>
        <button type="button" class="ui-button match-action" :disabled="busy" @click="draft = undefined; error = ''">Отмена</button></div>
    </form>
  </div>
</template>

<style scoped>
.review, form { display: grid; gap: 6px; margin-top: 6px; justify-items: start; }
form, form > :is(textarea, input) { width: 100%; min-width: 0; }
p { margin: 0; white-space: pre-wrap; }
form { display: flex; align-items: center; flex-wrap: wrap; }
form > input { flex: 1 1 9em; }
form > .server-actions { width: 100%; }
summary { cursor: pointer; }
</style>
