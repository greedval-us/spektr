<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { ruleLimits } from '../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../shared/config/telegram.js';
import { rulesText as text } from '../resources/rules.js';
import { actions } from '../resources/workspace.js';

type Draft = {
  kind: 'phrase' | 'sender';
  value: string;
  priority: number;
  comment: string;
  collectionId: string;
};

const props = defineProps<{
  item: Draft | null;
  collections: Array<{ id: string; name: string }>;
  defaultCollectionId: string;
  busy: boolean;
}>();
const emit = defineEmits<{ save: [draft: Draft]; cancel: [] }>();
const kind = shallowRef<Draft['kind']>(props.item?.kind ?? 'phrase');
const value = shallowRef(props.item?.value ?? '');
const priority = shallowRef(props.item?.priority ?? ruleLimits.defaultPriority);
const comment = shallowRef(props.item?.comment ?? '');
const collectionId = shallowRef(props.item?.collectionId ?? props.defaultCollectionId);
const invalidSender = computed(() => kind.value === 'sender' && value.value !== '' && !isPositiveId(value.value.trim()));
const canSave = computed(() => !props.busy && !!value.value.trim() && !invalidSender.value);

function submit() {
  if (!canSave.value) return;
  emit('save', { kind: kind.value, value: value.value.trim(), priority: priority.value,
    comment: comment.value, collectionId: collectionId.value });
}
</script>

<template>
  <form class="server-form" @submit.prevent="submit">
    <fieldset class="field-group server-form" :disabled="busy">
      <label class="server-field preference-label" for="rule-kind">{{ text.kind }}
        <select id="rule-kind" v-model="kind" class="ui-select" :disabled="!!item">
          <option value="phrase">{{ text.phrase }}</option>
          <option value="sender">{{ text.sender }}</option>
        </select>
      </label>
      <label class="server-field preference-label" for="rule-value">{{ text[kind] }}
        <input id="rule-value" v-model="value" class="server-input" type="text" required autofocus
          :inputmode="kind === 'sender' ? 'numeric' : 'text'" :aria-invalid="invalidSender"
          :aria-describedby="invalidSender ? 'rule-sender-error' : undefined" />
      </label>
      <p v-if="invalidSender" id="rule-sender-error" class="field-hint server-error" role="alert">{{ text.badSenderId }}</p>
      <div class="rules-fields">
        <label class="server-field preference-label" for="rule-priority">{{ text.priority }}
          <input id="rule-priority" v-model.number="priority" class="server-input" type="number" :min="ruleLimits.minPriority"
            :max="ruleLimits.maxPriority" step="1" required />
        </label>
        <label class="server-field preference-label" for="rule-collection">{{ text.collection }}
          <select id="rule-collection" v-model="collectionId" class="ui-select">
            <option value="">{{ text.none }}</option>
            <option v-for="group in collections" :key="group.id" :value="group.id">{{ group.name }}</option>
          </select>
        </label>
      </div>
      <label class="server-field preference-label" for="rule-comment">{{ text.comment }}
        <textarea id="rule-comment" v-model="comment" class="server-input target-references" rows="2"></textarea>
      </label>
    </fieldset>
    <div class="server-actions">
      <button type="button" class="ui-button action-button" :disabled="busy" @click="emit('cancel')">{{ actions.cancel }}</button>
      <button id="rule-submit" type="submit" class="ui-button action-button action-primary" :disabled="!canSave">{{ text.save }}</button>
    </div>
  </form>
</template>
