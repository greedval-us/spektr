<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { isRulePriority, ruleLimits } from '../../../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../../../shared/config/telegram.js';
import type { RuleFields } from '../stores/ruleDraft.ts';
import { rulesText as text } from '../../../resources/rules.js';
import { actions } from '../../../resources/workspace.js';
import FormTextarea from '../../../shared/FormTextarea.vue';
import DirectorySelect from '../../../shared/DirectorySelect.vue';

const props = defineProps<{
  fields: RuleFields;
  editing: boolean;
  collections: Array<{ id: string; name: string }>;
  busy: boolean;
}>();
const emit = defineEmits<{ save: [draft: RuleFields]; change: [draft: RuleFields]; cancel: [] }>();
const kind = shallowRef(props.fields.kind);
const value = shallowRef(props.fields.value);
const priority = shallowRef(props.fields.priority);
const comment = shallowRef(props.fields.comment);
const collectionId = shallowRef(props.fields.collectionId);
const invalidSender = computed(() => kind.value === 'sender' && value.value !== '' && !isPositiveId(value.value.trim()));
const canSave = computed(() => !props.busy && !!value.value.trim() && !invalidSender.value && isRulePriority(priority.value));
const draftFields = computed(() => ({ kind: kind.value, value: value.value, priority: priority.value,
  comment: comment.value, collectionId: collectionId.value }));
watch(draftFields, draft => emit('change', draft), { flush: 'sync' });

function submit() {
  if (!canSave.value) return;
  emit('save', { ...draftFields.value, value: value.value.trim() });
}
</script>

<template>
  <form class="server-form" @submit.prevent="submit">
    <fieldset class="field-group server-form" :disabled="busy">
      <div class="rules-fields">
        <label class="server-field preference-label" for="rule-kind">{{ text.kind }}
          <select id="rule-kind" v-model="kind" class="ui-select" :disabled="editing">
            <option value="phrase">{{ text.phrase }}</option>
            <option value="sender">{{ text.sender }}</option>
          </select>
        </label>
        <label class="server-field preference-label" for="rule-value">{{ text[kind] }}
          <input id="rule-value" v-model="value" class="server-input" type="text" required autofocus
            :inputmode="kind === 'sender' ? 'numeric' : 'text'" :aria-invalid="invalidSender"
            :aria-describedby="invalidSender ? 'rule-sender-error' : undefined" />
        </label>
      </div>
      <p v-if="invalidSender" id="rule-sender-error" class="field-hint server-error" role="alert">{{ text.badSenderId }}</p>
      <div class="rules-fields">
        <label class="server-field preference-label" for="rule-priority">{{ text.priority }}
          <input id="rule-priority" v-model.number="priority" class="server-input" type="number" :min="ruleLimits.minPriority"
            :max="ruleLimits.maxPriority" step="1" required />
        </label>
        <DirectorySelect id="rule-collection" v-model="collectionId" :label="text.collection" :items="collections">
          <option value="">{{ text.none }}</option>
        </DirectorySelect>
      </div>
      <label class="server-field preference-label" for="rule-comment">{{ text.comment }}
        <FormTextarea id="rule-comment" v-model="comment" />
      </label>
    </fieldset>
    <div class="server-actions">
      <button type="button" class="ui-button action-button" :disabled="busy" @click="emit('cancel')">{{ actions.cancel }}</button>
      <button id="rule-submit" type="submit" class="ui-button action-button action-primary" :disabled="!canSave">{{ text.save }}</button>
    </div>
  </form>
</template>
