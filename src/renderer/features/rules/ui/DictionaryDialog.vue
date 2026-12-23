<script setup lang="ts">
import SearchField from '../../../shared/SearchField.vue';
import { navigateRows } from '../../../shared/rowNavigation.ts';
import ActionIcon from '../../../shared/ActionIcon.vue';
import FormTextarea from '../../../shared/FormTextarea.vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import { DesktopError, useRulesApi } from '../../../api/desktop.ts';
import type { DictionaryState } from '../../../api/types.ts';
import { maxEntries, maxForms, wordPattern, type Entry } from '../../../../shared/contracts/vocabulary.ts';

const emit = defineEmits<{ close: [] }>();
const api = useRulesApi();
const dialog = useTemplateRef('dialog');
const lemmaInput = useTemplateRef('lemmaInput');
const state = shallowRef<DictionaryState>();
const lemma = ref('');
const forms = ref('');
const search = ref('');
const editing = ref(false);
const deleting = ref(false);
const busy = ref(false);
const error = ref('');
const notice = ref('');
const clean = (s: string) => s.trim().normalize('NFC').toLowerCase();
const key = computed(() => clean(lemma.value));
const words = computed(() => [...new Set(clean(forms.value).split(/[,;\s]+/u).filter(Boolean))]);
const visible = computed(() => state.value?.entries.filter(item =>
  [item.lemma, ...item.forms].some(word => word.includes(clean(search.value)))) ?? []);
const problem = computed(() => {
  if (!state.value || !key.value) return '';
  if (!wordPattern.test(key.value) || words.value.some(word => !wordPattern.test(word))) {
    return 'Используйте только русские буквы, до 64 букв в слове.';
  }
  if (words.value.includes(key.value)) return 'Не повторяйте начальную форму в списке.';
  if (words.value.length > maxForms) return 'Укажите до 32 форм.';
  if (!editing.value && state.value.entries.length >= maxEntries) return 'В словаре уже 500 записей.';
  const draft = new Set([key.value, ...words.value]);
  const overlap = state.value.entries.find(item => !(editing.value && item.lemma === key.value) &&
    [item.lemma, ...item.forms].some(word => draft.has(word)));
  return overlap ? 'Есть пересечение с записью «' + overlap.lemma + '». Откройте её для изменения.' : '';
});

function startEdit(item?: Entry) {
  edit(item);
  void nextTick(() => {
    if (item) dialog.value?.querySelector('textarea')?.focus();
    else lemmaInput.value?.focus();
  });
}

function edit(item?: Entry) {
  editing.value = !!item;
  deleting.value = false;
  lemma.value = item?.lemma ?? '';
  forms.value = item?.forms.join(', ') ?? '';
  notice.value = error.value = '';
}

async function load() {
  busy.value = true;
  error.value = '';
  try { state.value = await api.getDictionary(); }
  catch (cause) {
    error.value = cause instanceof DesktopError && cause.code === 'UNIMPLEMENTED'
      ? 'Для редактирования словаря обновите сервер Spektr.' : (cause as Error).message;
  } finally { busy.value = false; }
}

async function save(remove: boolean) {
  if (!state.value || busy.value || (!remove && (problem.value || !key.value || !words.value.length))) return;
  busy.value = true;
  const name = key.value;
  try {
    state.value = await api.saveDictionaryEntry({ revision: state.value.revision, lemma: name, remove,
      forms: remove ? [] : words.value });
    edit();
    search.value = '';
    notice.value = 'Запись «' + name + (remove ? '» удалена.' : '» сохранена.');
  } catch (cause) {
    if (cause instanceof DesktopError && cause.code === 'ABORTED') {
      edit();
      await load();
      if (!error.value) error.value = 'Словарь изменён другим пользователем. Проверьте актуальную запись.';
    } else error.value = (cause as Error).message;
  } finally { busy.value = false; }
}

onMounted(() => { dialog.value?.showModal(); void load(); });
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" aria-labelledby="dictionary-title" class="session-confirm-dialog vocabulary"
    @cancel.prevent="!busy && emit('close')">
    <div class="server-form">
      <header>
        <h2 id="dictionary-title" class="appearance-title">Словарь словоформ</h2>
        <button id="dictionary-close" type="button" class="ui-button tool-icon" title="Закрыть" aria-label="Закрыть"
          :disabled="busy" @click="emit('close')"><ActionIcon name="close" /></button>
      </header>
      <template v-if="state">
        <details>
          <summary>Источники и обновления словаря</summary>
          <p class="field-hint">OpenCorpora MAWO · {{ state.primaryRevision }} · Викисловарь · {{ state.wikiDate }}</p>
          <p class="field-hint">{{ state.automatic ? 'Сервер проверяет обновления каждый день.' : 'Автообновление на сервере отключено.' }}</p>
        </details>
        <p class="field-hint">Записи общие для всех клиентов. Добавленное слово можно использовать в правилах.</p>
        <form v-if="!deleting" class="server-form" @submit.prevent="save(false)">
          <label class="server-field">Начальная форма
            <input ref="lemmaInput" id="dictionary-lemma" v-model="lemma" class="server-input" placeholder="чатбот" maxlength="64"
              :disabled="busy || editing" required />
          </label>
          <label class="server-field"><span>Другие формы · {{ words.length }} из {{ maxForms }}</span>
            <FormTextarea id="dictionary-forms" v-model="forms" maxlength="2200"
              placeholder="Через запятую или пробел" :disabled="busy" required />
          </label>
          <p v-if="problem" class="server-error" role="alert">{{ problem }}</p>
          <div class="server-actions">
            <button v-if="editing" type="button" class="ui-button action-button action-danger" :disabled="busy"
              @click="deleting = true">Удалить</button>
            <button v-if="editing" type="button" class="ui-button action-button" :disabled="busy" @click="startEdit()">Отмена</button>
            <button type="submit" id="dictionary-save" class="ui-button action-button action-primary"
              :disabled="busy || !!problem || !key || !words.length">{{ editing ? 'Сохранить' : 'Добавить' }}</button>
          </div>
        </form>
        <template v-else>
          <p>Удалить «{{ lemma }}» и все его формы из общего словаря?</p>
          <div class="server-actions">
            <button class="ui-button action-button" :disabled="busy" @click="deleting = false">Отмена</button>
            <button id="dictionary-delete" class="ui-button action-button action-danger" :disabled="busy"
              @click="save(true)">Удалить запись</button>
          </div>
        </template>
        <p v-if="notice" role="status" class="field-hint">{{ notice }}</p>
        <div class="server-field">
          <label for="dictionary-search">Пользовательские слова · {{ search.trim() ? visible.length + ' из ' : '' }}{{ state.entries.length }}</label>
          <SearchField id="dictionary-search" v-model="search" placeholder="Найти слово или форму" />
        </div>
        <div v-if="visible.length" class="words" @keydown="navigateRows">
          <button v-for="item in visible" :key="item.lemma" type="button" data-row-action="primary" :disabled="busy || deleting"
            :aria-pressed="editing && key === item.lemma" @click="startEdit(item)">
            <strong>{{ item.lemma }}</strong> <span>{{ item.forms.join(', ') }}</span>
          </button>
        </div>
        <p v-else class="field-hint">{{ state.entries.length ? 'Ничего не найдено.' : 'Здесь появятся добавленные слова.' }}</p>
      </template>
      <p v-else-if="busy" role="status">Загрузка…</p>
      <p v-if="error" class="server-error" role="alert">{{ error }}</p>
    </div>
  </dialog>
</template>

<style scoped>
.vocabulary { inline-size: 36rem; }
header { position: sticky; top: calc(-1 * var(--dialog-inset)); z-index: 1; background: var(--surface);
  padding-block: 4px; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
header button { flex: none; }
summary { cursor: pointer; color: var(--accent); }
p, h2 { margin: 0; }
.words { min-width: 0; border-block-start: 1px solid var(--line); }
.words button {
  display: grid; inline-size: 100%; gap: 2px; padding: 6px; overflow-wrap: anywhere; text-align: start; border: 0;
  border-block-end: 1px solid var(--line); background: transparent; color: inherit; font: inherit; cursor: pointer;
}
.words button:is(:hover, [aria-pressed="true"]) { background: var(--accent-soft); }
.words span { color: var(--muted); }
@container modal (min-width: 27em) {
  .words button { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 8px; }
}
</style>
