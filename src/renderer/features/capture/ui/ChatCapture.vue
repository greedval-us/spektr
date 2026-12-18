<script setup lang="ts">
import DetailDialog from '../../../shared/DetailDialog.vue';
import { computed, onMounted, ref } from 'vue';
import { captureModes as modes } from '../../../../shared/config/capture.js';
import { captureText as text } from '../../../resources/capture.js';
import CaptureScenarioForm from './CaptureScenarioForm.vue';
import DirectorySelect from '../../../shared/DirectorySelect.vue';
import { useCaptureForm } from '../useCaptureForm.ts';

import type { Membership, Selection } from '../../../api/types.ts';

const props = defineProps<{ selection: Selection; isCurrent: (selection: Selection) => boolean }>();
const emit = defineEmits<{ back: []; applied: [count: number]; refreshed: [rows: Membership[]] }>();
const { chats, mode, scenarioId, initial, scenarios, review, error: readError, submitError, applying, canApply, acknowledge, retry, apply } =
  useCaptureForm(props.selection, {
    isCurrent: props.isCurrent,
    onUpdate: rows => emit('refreshed', rows),
    onApplied: count => emit('applied', count),
  });
const { catalog, selected, missing, editing, confirming, busy: saving, error, notice, edit, reload, save, remove } =
  scenarios;
const busy = computed(() => applying.value || saving.value);
const showCurrent = ref(false);
const heading = ref<HTMLElement | null>(null);
onMounted(() => heading.value?.focus());
</script>

<template>
  <section class="membership-detail capture-settings" data-chat-capture :aria-label="text.title">
    <button type="button" class="ui-button membership-back" data-capture-back :disabled="busy" @click="emit('back')">
      <span class="disclosure-chevron" aria-hidden="true"></span>{{ text.back }}
    </button>
    <h3 ref="heading" tabindex="-1">{{ text.title }}</h3>
    <p v-if="chats?.length" class="capture-selection">{{ chats.length === 1 ? chats[0]?.title : text.selected(chats.length) }}</p>
    <div v-if="readError" class="detail-failure">
      <p class="field-hint server-error" role="alert">{{ readError }}</p>
      <button type="button" class="ui-button action-button" :disabled="busy" @click="retry">{{ text.retry }}</button>
    </div>
    <p v-else-if="!chats" class="field-hint" role="status">{{ text.checking }}</p>
    <p v-if="submitError" class="field-hint server-error" role="alert">{{ submitError }}</p>
    <div v-if="review" class="capture-form" data-capture-review>
      <p class="field-hint" role="alert">{{ review }}</p>
      <template v-if="chats?.length && !editing">
        <button type="button" class="ui-button action-button" aria-haspopup="dialog"
          @click="showCurrent = true">{{ text.currentSettings }}</button>
        <DetailDialog v-if="showCurrent" v-model="showCurrent" :title="text.currentSettings">
          <ul>
            <li v-for="chat in chats" :key="chat.chatId">
              {{ chat.title }} · {{ chat.paused ? text.paused : text.active }} · {{ chat.scenarioName || text.allRules }}
            </li>
          </ul>
        </DetailDialog>
        <button type="button" class="ui-button action-button" data-capture-acknowledge :disabled="busy"
          @click="acknowledge">{{ text.acknowledge }}</button>
      </template>
    </div>
    <div v-if="error || (catalog && missing && !editing)" class="detail-failure">
      <p class="field-hint server-error" role="alert">{{ error || text.missing }}</p>
      <button type="button" class="ui-button action-button" data-scenario-reload :disabled="busy" @click="reload">
        {{ editing?.item ? text.reloadScenario : text.refreshScenarios }}
      </button>
    </div>
    <p v-if="notice && !editing" class="field-hint" role="status">{{ notice }}</p>
    <p v-if="!catalog && saving" class="field-hint" role="status">{{ text.loading }}</p>
    <CaptureScenarioForm v-else-if="editing && catalog" :key="editing.item?.version ?? 'new'" :scenario="editing.item"
      :collections="catalog.collections" :busy="busy" @save="save" @cancel="editing = null; error = ''" />
    <fieldset v-else-if="catalog && chats?.length" class="capture-form" :disabled="busy">
      <label class="server-field preference-label">{{ text.mode }}
        <select v-model="mode" class="ui-select" data-capture-mode>
          <option v-if="initial.mode === modes.keep" :value="modes.keep">{{ text.keep }}</option>
          <option :value="modes.active">{{ text.active }}</option>
          <option :value="modes.paused">{{ text.paused }}</option>
        </select>
      </label>
      <p v-if="mode === modes.paused" class="field-hint">{{ text.pauseHint }}</p>
      <DirectorySelect v-model="scenarioId" :items="catalog.scenarios" :label="text.scenario" data-capture-scenario>
        <option v-if="initial.scenarioId === modes.keep" :value="modes.keep">{{ text.keep }}</option>
        <option value="">{{ text.allRules }}</option>
      </DirectorySelect>
      <div v-if="selected" class="capture-summary">
        <strong>{{ catalog.collections.find(item => item.id === selected?.collectionId)?.name }}</strong>
        <span>{{ text.priority }} · {{ selected.minPriority }}</span>
        <span>{{ text.usage(selected.usageCount) }}</span>
      </div>
      <p v-if="!catalog.collections.length" class="field-hint">{{ text.noCollections }}</p>
      <div v-else-if="confirming" class="capture-actions">
        <button type="button" class="ui-button action-button" @click="confirming = false">{{ text.cancel }}</button>
        <button type="button" class="ui-button action-button action-danger" data-scenario-confirm-remove
          @click="remove">{{ text.confirmRemove }}</button>
      </div>
      <div v-else class="capture-actions">
        <button type="button" class="ui-button action-button" data-scenario-new @click="edit()">{{ text.new }}</button>
        <button v-if="selected" type="button" class="ui-button action-button" data-scenario-edit
          @click="edit(selected)">{{ text.edit }}</button>
        <button v-if="selected && !selected.usageCount" type="button" class="ui-button action-button" data-scenario-remove
          @click="confirming = true">{{ text.remove }}</button>
      </div>
      <div class="capture-actions capture-footer">
        <button type="button" class="ui-button action-button" @click="emit('back')">{{ text.cancel }}</button>
        <button type="button" class="ui-button action-button action-primary" data-capture-apply
          :disabled="!canApply" @click="apply">{{ text.apply }}</button>
      </div>
    </fieldset>
  </section>
</template>
