<script setup>
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { rulesText as text } from '../resources/rules.js';
import { actions } from '../resources/workspace.js';
import { useRulesStore } from '../stores/rules.js';
import RuleEntryForm from './RuleEntryForm.vue';

const props = defineProps({
  mode: { type: String, required: true },
  item: { type: Object, default: null },
});
const emit = defineEmits(['close']);
const store = useRulesStore();
const dialog = useTemplateRef('dialog');
const error = shallowRef('');
// Keep the identity from the opened form even if a background read replaces the list.
const identity = props.item ? { id: props.item.id, version: props.item.version } : {};
const name = shallowRef(props.item?.name ?? '');
const deleting = computed(() => props.mode === 'deleteRule' || props.mode === 'deleteCollection');
const title = computed(() => {
  if (props.mode === 'deleteRule') return text.removeRule(props.item.value);
  if (props.mode === 'deleteCollection') return text.removeCollection(props.item.name);
  if (props.mode === 'collection') return props.item ? text.renameCollection : text.createCollection;
  return props.item ? text.editRule : text.add;
});

async function submit(draft) {
  if (store.changing) return;
  error.value = '';
  try {
    if (props.mode === 'rule') {
      if (await store.saveRule({ ...draft, ...identity })) emit('close', text.ruleSaved);
    } else if (props.mode === 'collection') {
      if (await store.saveCollection({ ...identity, name: name.value.trim() })) emit('close', text.collectionSaved);
    } else if (props.mode === 'deleteRule') {
      if (await store.deleteRule({ ...identity, kind: props.item.kind })) emit('close', text.ruleRemoved);
    } else if (props.mode === 'deleteCollection') {
      if (await store.deleteCollection(identity)) emit('close', text.collectionRemoved);
    }
  } catch (cause) { error.value = cause.message || text.changeFailed; }
}

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog" aria-labelledby="rule-dialog-title"
    @cancel.prevent="!store.changing && emit('close')">
    <div class="server-form">
      <h2 id="rule-dialog-title" class="appearance-title">{{ title }}</h2>
      <RuleEntryForm v-if="mode === 'rule'" :item="item" :collections="store.collections"
        :default-collection-id="store.collectionId" :busy="store.changing" @save="submit" @cancel="emit('close')" />
      <form v-else class="server-form" @submit.prevent="submit()">
        <label v-if="mode === 'collection'" class="server-field preference-label" for="collection-name">{{ text.collectionName }}
          <input id="collection-name" v-model="name" class="server-input" type="text" required autofocus :disabled="store.changing" />
        </label>
        <p v-else-if="mode === 'deleteCollection'" class="field-hint">{{ text.collectionEffect }}</p>
        <div class="server-actions">
          <button type="button" class="ui-button action-button" :autofocus="deleting" :disabled="store.changing"
            @click="emit('close')">{{ actions.cancel }}</button>
          <button v-if="deleting" type="submit" class="ui-button action-button action-danger" data-confirm-delete
            :disabled="store.changing">{{ text.remove }}</button>
          <button v-else id="collection-submit" type="submit" class="ui-button action-button action-primary"
            :disabled="store.changing || !name.trim()">{{ text.save }}</button>
        </div>
      </form>
      <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
    </div>
  </dialog>
</template>
