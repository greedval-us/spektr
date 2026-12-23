<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import csvTemplate from '../../../assets/templates/rule-import.csv?url&no-inline';
import excelTemplate from '../../../assets/templates/rule-import.xlsx?url&no-inline';
import { importText as text } from '../../../resources/ruleImport.js';
import { rulesText } from '../../../resources/rules.js';
import { actions } from '../../../resources/workspace.js';
import { useRulesStore } from '../stores/rules.ts';
import { useRuleFile } from '../useRuleFile.ts';
import RuleImportPreview from './RuleImportPreview.vue';
import DirectorySelect from '../../../shared/DirectorySelect.vue';

const emit = defineEmits<{ close: [message?: string] }>();
const store = useRulesStore();
const dialog = useTemplateRef('dialog');
const { rules, reading, error, selectFile } = useRuleFile();
const collectionId = ref(store.collectionId);
const templateFormat = ref('xlsx');
const phrases = computed(() => rules.value.filter(rule => rule.kind === 'phrase').length);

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
  } catch (cause) { error.value = cause instanceof Error ? cause.message : rulesText.changeFailed; }
}

onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => {
  dialog.value?.close();
});
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog rule-import-dialog" aria-labelledby="rule-import-title"
    @cancel.prevent="!store.changing && $emit('close')">
    <form class="server-form" @submit.prevent="submit">
      <h2 id="rule-import-title" class="appearance-title">{{ text.open }}</h2>
      <div class="import-body">
        <div class="import-tools">
          <details>
            <summary>Как подготовить файл</summary>
            <p id="rule-import-format" class="field-hint">{{ text.format }} {{ text.excelHint }}</p>
          </details>
          <div class="server-actions rule-template-tools">
            <select v-model="templateFormat" id="rule-template-format" class="ui-select" :aria-label="text.templateFormat">
              <option value="xlsx">XLSX</option>
              <option value="csv">CSV</option>
            </select>
            <a id="rule-template-download" class="ui-button action-button"
              :href="templateFormat === 'xlsx' ? excelTemplate : csvTemplate"
              :download="text.templateName + '.' + templateFormat">{{ text.downloadTemplate }}</a>
          </div>
        </div>
        <div class="import-fields">
          <label class="server-field preference-label" for="rule-file">{{ text.file }}
            <input id="rule-file" class="server-input" type="file" accept=".xlsx,.csv" autofocus
              aria-describedby="rule-import-format" :disabled="store.changing" @change="selectFile" />
          </label>
          <DirectorySelect id="rule-import-collection" v-model="collectionId" :items="store.collections"
            :label="rulesText.collection" :disabled="store.changing">
            <option value="">{{ rulesText.none }}</option>
          </DirectorySelect>
        </div>
        <p v-if="reading || rules.length" class="field-hint" role="status">
          {{ reading ? text.reading : store.changing ? text.saving : text.ready(phrases, rules.length - phrases) }}
        </p>
        <RuleImportPreview v-if="rules.length" :rules="rules" />
      </div>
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
