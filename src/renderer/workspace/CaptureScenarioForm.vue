<script setup>
import { ref } from 'vue';
import { captureLimits } from '../../shared/config/capture.js';
import { ruleLimits } from '../../shared/config/ruleCatalog.js';
import { captureText as text } from '../resources/capture.js';

const props = defineProps({ scenario: Object, collections: Array, busy: Boolean });
const emit = defineEmits(['save', 'cancel']);
const name = ref(props.scenario?.name ?? '');
const collectionId = ref(props.scenario?.collectionId ?? '');
const minPriority = ref(props.scenario?.minPriority ?? ruleLimits.defaultPriority);
</script>

<template>
  <form @submit.prevent="emit('save', { name: name.trim(), collectionId, minPriority })">
    <fieldset class="capture-form" :disabled="busy">
      <legend>{{ scenario ? text.editTitle : text.new }}</legend>
      <p v-if="scenario?.usageCount" class="field-hint">{{ text.linked(scenario.usageCount) }}</p>
      <label class="server-field preference-label">{{ text.name }}
        <input v-model="name" class="server-input" data-scenario-name required :maxlength="captureLimits.scenarioName" />
      </label>
      <div class="capture-fields">
        <label class="server-field preference-label">{{ text.collection }}
          <select v-model="collectionId" class="ui-select" data-scenario-collection required>
            <option value="" disabled>{{ text.chooseCollection }}</option>
            <option v-for="item in collections" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
        <label class="server-field preference-label">{{ text.priority }}
          <input v-model.number="minPriority" class="server-input" type="number" data-scenario-priority
            required :min="ruleLimits.minPriority" step="1" :max="ruleLimits.maxPriority" />
        </label>
      </div>
      <p class="field-hint">{{ text.threshold }}</p>
      <div class="capture-actions">
        <button class="ui-button action-button" type="button" @click="emit('cancel')">{{ text.cancel }}</button>
        <button class="ui-button action-button action-primary" data-scenario-save :disabled="!name.trim() || !collectionId">
          {{ text.save }}
        </button>
      </div>
    </fieldset>
  </form>
</template>
