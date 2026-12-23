<script setup lang="ts">
import FormTextarea from '../../../shared/FormTextarea.vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { ref, shallowRef } from 'vue';
import { useCaptureApi, useMatchesApi } from '../../../api/desktop.ts';
import type { MatchesApi, Scenario } from '../../../api/types.ts';

const capture = useCaptureApi();
const matches = useMatchesApi();
const text = ref('');
const senderId = ref('');
const scenarioId = ref('');
const busy = ref(false);
const error = ref('');
const scenarios = shallowRef<Scenario[]>([]);
const result = shallowRef<Awaited<ReturnType<MatchesApi['previewRules']>>>();
const visible = ref(false);
async function load() {
  visible.value = true;
  try { scenarios.value = (await capture.listCaptureScenarios()).scenarios; }
  catch (cause) { error.value = (cause as Error).message; }
}
async function preview() {
  busy.value = true;
  error.value = '';
  result.value = undefined;
  try {
    result.value = await matches.previewRules({ text: text.value, senderId: senderId.value.trim(), scenarioId: scenarioId.value });
  } catch (cause) { error.value = (cause as Error).message; }
  finally { busy.value = false; }
}
</script>

<template>
  <button type="button" class="ui-button action-button preview-trigger" aria-label="Проверить текст" title="Проверить текст" aria-haspopup="dialog" @click="load">
    <ActionIcon name="search" /><span>Проверить текст</span>
  </button>
  <DetailDialog v-if="visible" v-model="visible" title="Проверить текст" class="rule-preview" focus-field>
    <form @submit.prevent="preview" @input="result = undefined">
      <FormTextarea v-model="text" aria-label="Тестовое сообщение" maxlength="8192" autofocus
        placeholder="Текст для проверки без публикации в Telegram" :disabled="busy" />
      <input v-model="senderId" class="server-input" placeholder="ID автора" aria-label="ID автора" :disabled="busy" />
      <select v-model="scenarioId" class="ui-select" aria-label="Сценарий проверки" :disabled="busy">
        <option value="">Все правила</option>
        <option v-for="scenario in scenarios" :key="scenario.id" :value="scenario.id">{{ scenario.name }}</option>
      </select>
      <button type="submit" class="ui-button action-button action-primary" :disabled="busy || !(text || senderId)">
        {{ busy ? 'Проверка…' : 'Проверить' }}
      </button>
    </form>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <template v-if="result">
      <p role="status">Совпадений {{ result.total }} · Сценарий исключил {{ result.excluded }}
        <span v-if="result.total > result.reasons.length"> · Показаны первые {{ result.reasons.length }}</span>
      </p>
      <p v-for="(reason,i) in result.reasons" :key="i">{{ reason.value }} · {{ reason.matchedText }} · Приоритет {{ reason.priority }}</p>
    </template>
  </DetailDialog>
</template>

<style scoped>
form { display: flex; gap: 7px; flex-wrap: wrap; align-items: end; }
textarea { flex: 1 0 100%; min-block-size: calc(3lh + 10px); }
input, select { flex: 1 1 10em; min-width: 0; }
p { margin-block: 6px; overflow-wrap: anywhere; }
p + p { padding-top: 6px; border-top: 1px solid var(--line); }
</style>
