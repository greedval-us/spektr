<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { isCollectionNameSizeValid } from '../../../../shared/contracts/limits.js';
import { rulesText as text } from '../../../resources/rules.js';
import { actions } from '../../../resources/workspace.js';
import { useRulesStore } from '../stores/rules.ts';
import type { RuleFields } from '../stores/ruleDraft.ts';
import RuleEntryForm from './RuleEntryForm.vue';
import { dialogTitle, identity, type RuleDialogState } from '../ruleDialog.ts';

const props = defineProps<{ state: RuleDialogState }>();
const emit = defineEmits<{ close: [message?: string] }>();
const store = useRulesStore();
const dialog = useTemplateRef('dialog');
const error = shallowRef('');
// Keep the identity from the opened form even if a background read replaces the list.
const state = props.state;
const name = shallowRef(state.mode === 'collection' ? state.item?.name ?? '' : '');
const tooLong = computed(() => !isCollectionNameSizeValid(name.value));
const deleting = computed(() => state.mode === 'deleteRule' || state.mode === 'deleteCollection');
const title = dialogTitle(state);

async function submit(draft?: RuleFields) {
  if (store.changing || tooLong.value) return;
  error.value = '';
  try {
    if (state.mode === 'rule' && draft) {
      const input = state.item ? { ...draft, ...identity(state.item) } : draft;
      if (await store.saveRule(input)) emit('close', text.ruleSaved);
    } else if (state.mode === 'collection') {
      const input = { name: name.value.trim(), ...(state.item ? identity(state.item) : {}) };
      if (await store.saveCollection(input)) emit('close', text.collectionSaved);
    } else if (state.mode === 'deleteRule') {
      if (await store.deleteRule({ ...identity(state.item), kind: state.item.kind })) emit('close', text.ruleRemoved);
    } else if (state.mode === 'deleteCollection') {
      if (await store.deleteCollection(identity(state.item))) emit('close', text.collectionRemoved);
    }
  } catch (cause) { error.value = cause instanceof Error ? cause.message : text.changeFailed; }
}

onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog" :class="{ 'rule-dialog': state.mode === 'rule' }" aria-labelledby="rule-dialog-title"
    @cancel.prevent="!store.changing && emit('close')">
    <div class="server-form">
      <h2 id="rule-dialog-title" class="appearance-title">{{ title }}</h2>
      <template v-if="state.mode === 'rule'">
        <p v-if="state.restored" class="field-hint" role="status">{{ text.restored }}</p>
        <RuleEntryForm v-if="store.draft" :fields="store.draft.fields" :editing="!!state.item" :collections="store.collections"
          :busy="store.changing || store.loading" @change="store.editDraft" @save="submit" @cancel="emit('close')" />
      </template>
      <form v-else class="server-form" @submit.prevent="submit()">
        <label v-if="state.mode === 'collection'" class="server-field preference-label" for="collection-name">{{ text.collectionName }}
          <input id="collection-name" v-model="name" class="server-input" type="text" required autofocus
            :disabled="store.changing" :aria-invalid="tooLong" :aria-describedby="tooLong ? 'collection-size-error' : undefined" />
          <span v-if="tooLong" id="collection-size-error" class="field-hint server-error" role="alert">{{ text.nameSizeError }}</span>
        </label>
        <p v-else-if="state.mode === 'deleteCollection'" class="field-hint">{{ text.collectionEffect }}</p>
        <div class="server-actions">
          <button type="button" class="ui-button action-button" :autofocus="deleting" :disabled="store.changing"
            @click="emit('close')">{{ actions.cancel }}</button>
          <button v-if="deleting" type="submit" class="ui-button action-button action-danger" data-confirm-delete
            :disabled="store.changing">{{ text.remove }}</button>
          <button v-else id="collection-submit" type="submit" class="ui-button action-button action-primary"
            :disabled="store.changing || !name.trim() || tooLong">{{ text.save }}</button>
        </div>
      </form>
      <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
    </div>
  </dialog>
</template>
