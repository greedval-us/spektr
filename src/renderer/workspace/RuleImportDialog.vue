<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import csvTemplate from '../assets/templates/rule-import.csv?url&no-inline';
import excelTemplate from '../assets/templates/rule-import.xlsx?url&no-inline';
import { importText as text } from '../resources/ruleImport.js';
import { rulesText } from '../resources/rules.js';
import { actions } from '../resources/workspace.js';
import { useRulesStore } from '../stores/rules.js';
import RuleImportPreview from './RuleImportPreview.vue';

const emit = defineEmits(['close']);
const store = useRulesStore();
const dialog = ref(null);
const rules = shallowRef([]);
const collectionId = ref(store.collectionId);
const reading = ref(false);
const templateFormat = ref('xlsx');
const error = ref('');
const phrases = computed(() => rules.value.filter(rule => rule.kind === 'phrase').length);
let reader;

function selectFile(event) {
  reader?.terminate();
  reader = undefined;
  const input = event.target;
  const file = input.files[0];
  rules.value = [];
  error.value = '';
  reading.value = Boolean(file);
  if (!file) return;
  const worker = new Worker(new URL('./ruleFile.worker.js', import.meta.url), { type: 'module' });
  reader = worker;
  function finish(result) {
    if (reader !== worker) return;
    worker.terminate();
    reader = undefined;
    reading.value = false;
    if (result.error) {
      error.value = result.error;
      input.value = '';
    } else {
      rules.value = result.rules;
    }
  }
  worker.onmessage = event => finish(event.data);
  worker.onerror = () => finish({ error: text.badFile });
  worker.postMessage(file);
}

async function submit() {
  if (!rules.value.length || reading.value || store.changing) return;
  error.value = '';
  try {
    const result = await store.importRules({ rules: rules.value, collectionId: collectionId.value });
    if (!result) return;
    const summary = text.result(result.added, result.duplicates);
    if (result.error) {
      const row = rules.value[result.failedRule - 1]?.row;
      error.value = [summary, row ? text.interrupted(row) : text.unconfirmed, result.error].join(' ');
    } else {
      emit('close', summary);
    }
  } catch (cause) { error.value = cause.message || rulesText.changeFailed; }
}

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => {
  reader?.terminate();
  dialog.value?.close();
});
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog rule-import-dialog" aria-labelledby="rule-import-title"
    @cancel.prevent="!store.changing && $emit('close')">
    <form class="server-form" @submit.prevent="submit">
      <h2 id="rule-import-title" class="appearance-title">{{ text.open }}</h2>
      <p id="rule-import-format" class="field-hint">{{ text.format }} {{ text.excelHint }}</p>
      <div class="server-actions rule-template-tools">
        <select v-model="templateFormat" id="rule-template-format" class="ui-select" :aria-label="text.templateFormat">
          <option value="xlsx">Excel (.xlsx)</option>
          <option value="csv">CSV (.csv)</option>
        </select>
        <a id="rule-template-download" class="ui-button action-button"
          :href="templateFormat === 'xlsx' ? excelTemplate : csvTemplate"
          :download="text.templateName + '.' + templateFormat">{{ text.downloadTemplate }}</a>
      </div>
      <label class="server-field preference-label" for="rule-file">{{ text.file }}
        <input id="rule-file" class="server-input" type="file" accept=".xlsx,.csv" autofocus
          aria-describedby="rule-import-format" :disabled="store.changing" @change="selectFile" />
      </label>
      <label class="server-field preference-label" for="rule-import-collection">{{ rulesText.collection }}
        <select id="rule-import-collection" v-model="collectionId" class="ui-select" :disabled="store.changing">
          <option value="">{{ rulesText.none }}</option>
          <option v-for="item in store.collections" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>
      <p v-if="reading || rules.length" class="field-hint" role="status">
        {{ reading ? text.reading : store.changing ? text.saving : text.ready(phrases, rules.length - phrases) }}
      </p>
      <RuleImportPreview v-if="rules.length" :rules="rules" />
      <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
      <div class="server-actions">
        <button type="button" class="ui-button action-button" :disabled="store.changing" @click="$emit('close')">
          {{ actions.cancel }}
        </button>
        <button id="rule-import-submit" type="submit" class="ui-button action-button action-primary"
          :disabled="reading || store.changing || !rules.length">{{ text.choose }}</button>
      </div>
    </form>
  </dialog>
</template>
