<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue';
import { captureText as text } from '../resources/capture.js';
import CaptureScenarioForm from './CaptureScenarioForm.vue';

const props = defineProps({ selection: { type: Object, required: true } });
const emit = defineEmits(['back', 'applied']);
const { chats, accountName, userId } = props.selection;
const keep = 'keep';
function common(read) {
  const value = read(chats[0]);
  return chats.every(chat => read(chat) === value) ? value : keep;
}
const initialScenario = common(chat => chat.scenarioId || '');
const initialMode = common(chat => chat.paused ? 'paused' : 'active');
const scenarioId = ref(initialScenario);
const mode = ref(initialMode);
const catalog = shallowRef(null);
const selected = computed(() => catalog.value?.scenarios.find(item => item.id === scenarioId.value));
const editing = shallowRef(null);
const confirming = ref(false);
const busy = ref(false);
const error = ref('');
const notice = ref('');
const heading = ref(null);
const changeMode = computed(() => mode.value !== keep && mode.value !== initialMode);
const changeScenario = computed(() => scenarioId.value !== keep && scenarioId.value !== initialScenario);
const missing = computed(() => scenarioId.value !== keep && scenarioId.value && !selected.value);

async function run(action) {
  if (busy.value) return;
  error.value = notice.value = '';
  busy.value = true;
  try { await action(); }
  catch (cause) { error.value = cause.message || text.failure; }
  finally { busy.value = false; }
}

function load() {
  return run(async () => { catalog.value = await window.spektrTelegram.listCaptureScenarios(); });
}

function save(input) {
  return run(async () => {
    const saved = await window.spektrTelegram.saveCaptureScenario(input);
    const others = catalog.value.scenarios.filter(item => item.id !== saved.id);
    catalog.value = { ...catalog.value, scenarios: [...others, saved] };
    scenarioId.value = saved.id;
    editing.value = null;
    notice.value = changeScenario.value ? text.saved : text.updated;
  });
}

function remove() {
  return run(async () => {
    const id = selected.value.id;
    await window.spektrTelegram.deleteCaptureScenario({ id });
    catalog.value = { ...catalog.value, scenarios: catalog.value.scenarios.filter(item => item.id !== id) };
    scenarioId.value = initialScenario;
    confirming.value = false;
    notice.value = text.removed;
  });
}

function apply() {
  if (missing.value || !(changeMode.value || changeScenario.value)) return;
  return run(async () => {
    await window.spektrTelegram.setChatCapture({ accountName, userId, chatIds: chats.map(chat => chat.chatId),
      ...(changeMode.value && { paused: mode.value === 'paused' }),
      ...(changeScenario.value && { scenarioId: scenarioId.value }) });
    emit('applied', chats.length);
  });
}

onMounted(() => { heading.value?.focus(); load(); });
</script>

<template>
  <section class="membership-detail capture-settings" data-chat-capture :aria-label="text.title">
    <button type="button" class="ui-button membership-back" data-capture-back :disabled="busy" @click="emit('back')">
      <span class="disclosure-chevron" aria-hidden="true"></span>{{ text.back }}
    </button>
    <h3 ref="heading" tabindex="-1">{{ text.title }}</h3>
    <p class="capture-selection">{{ chats.length === 1 ? chats[0].title : text.selected(chats.length) }}</p>
    <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
    <p v-if="notice && !editing" class="field-hint" role="status">{{ notice }}</p>
    <template v-if="!catalog">
      <p v-if="busy" class="field-hint" role="status">{{ text.loading }}</p>
      <button v-else class="ui-button action-button" type="button" @click="load">{{ text.retry }}</button>
    </template>
    <CaptureScenarioForm v-else-if="editing" :scenario="editing.item" :collections="catalog.collections" :busy="busy"
      @save="save" @cancel="editing = null; error = ''" />
    <fieldset v-else class="capture-form" :disabled="busy">
      <label class="server-field preference-label">{{ text.mode }}
        <select v-model="mode" class="ui-select" data-capture-mode>
          <option v-if="initialMode === keep" :value="keep">{{ text.keep }}</option>
          <option value="active">{{ text.active }}</option>
          <option value="paused">{{ text.paused }}</option>
        </select>
      </label>
      <p v-if="mode === 'paused'" class="field-hint">{{ text.pauseHint }}</p>
      <label class="server-field preference-label">{{ text.scenario }}
        <select v-model="scenarioId" class="ui-select" data-capture-scenario @change="confirming = false; notice = ''">
          <option v-if="initialScenario === keep" :value="keep">{{ text.keep }}</option>
          <option value="">{{ text.allRules }}</option>
          <option v-for="item in catalog.scenarios" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>
      <p v-if="missing" class="field-hint server-error" role="alert">{{ text.missing }}</p>
      <div v-if="selected" class="capture-summary">
        <strong>{{ catalog.collections.find(item => item.id === selected.collectionId)?.name }}</strong>
        <span>{{ text.priority }} · {{ selected.minPriority }}</span>
        <span>{{ text.usage(selected.usageCount) }}</span>
      </div>
      <p v-if="!catalog.collections.length" class="field-hint">{{ text.noCollections }}</p>
      <div v-else-if="confirming" class="capture-actions">
        <button type="button" class="ui-button action-button" @click="confirming = false">{{ text.cancel }}</button>
        <button type="button" class="ui-button action-button action-danger" @click="remove">{{ text.confirmRemove }}</button>
      </div>
      <div v-else class="capture-actions">
        <button type="button" class="ui-button action-button" data-scenario-new @click="editing = {}">{{ text.new }}</button>
        <button v-if="selected" type="button" class="ui-button action-button" data-scenario-edit
          @click="editing = { item: selected }">{{ text.edit }}</button>
        <button v-if="selected && !selected.usageCount" type="button" class="ui-button action-button"
          @click="confirming = true">{{ text.remove }}</button>
      </div>
      <div class="capture-actions capture-footer">
        <button type="button" class="ui-button action-button" @click="emit('back')">{{ text.cancel }}</button>
        <button type="button" class="ui-button action-button action-primary" data-capture-apply
          :disabled="confirming || missing || !(changeMode || changeScenario)" @click="apply">{{ text.apply }}</button>
      </div>
    </fieldset>
  </section>
</template>
