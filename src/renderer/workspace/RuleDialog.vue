<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ruleLimits } from '../../shared/config/ruleCatalog.js';
import { isPositiveId } from '../../shared/config/telegram.js';
import { rulesText as text } from '../resources/rules.js';
import { actions } from '../resources/workspace.js';
import { useRulesStore } from '../stores/rules.js';

const props = defineProps({
  mode: { type: String, required: true },
  item: { type: Object, default: null },
});
const emit = defineEmits(['close']);
const store = useRulesStore();
const dialog = ref(null);
const error = ref('');
const kind = ref(props.item?.kind || 'phrase');
const value = ref(props.item?.value || '');
const invalidSender = computed(() => kind.value === 'sender' && value.value !== '' && !isPositiveId(value.value.trim()));
const priority = ref(props.item?.priority ?? ruleLimits.defaultPriority);
const comment = ref(props.item?.comment || '');
const collectionId = ref(props.item?.collectionId ?? store.collectionId);
const name = ref(props.item?.name || '');
const deleting = computed(() => props.mode === 'deleteRule' || props.mode === 'deleteCollection');
const title = computed(() => {
  if (props.mode === 'deleteRule') return text.removeRule(props.item.value);
  if (props.mode === 'deleteCollection') return text.removeCollection(props.item.name);
  if (props.mode === 'collection') return props.item ? text.renameCollection : text.createCollection;
  return props.item ? text.editRule : text.add;
});

async function submit() {
  error.value = '';
  try {
    let saved;
    let notice;
    const identity = props.item ? { id: props.item.id } : {};
    switch (props.mode) {
      case 'rule':
        if (invalidSender.value) return;
        saved = await store.saveRule({ ...identity, kind: kind.value, value: value.value.trim(),
          priority: priority.value, comment: comment.value, collectionId: collectionId.value });
        notice = text.ruleSaved;
        break;
      case 'collection':
        saved = await store.saveCollection({ ...identity, name: name.value.trim() });
        notice = text.collectionSaved;
        break;
      case 'deleteRule':
        saved = await store.deleteRule({ ...identity, kind: props.item.kind });
        notice = text.ruleRemoved;
        break;
      case 'deleteCollection':
        saved = await store.deleteCollection(identity);
        notice = text.collectionRemoved;
        break;
    }
    if (saved) emit('close', notice);
  } catch (cause) { error.value = cause.message || text.changeFailed; }
}

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-confirm-dialog" aria-labelledby="rule-dialog-title"
    @cancel.prevent="!store.changing && $emit('close')">
    <form class="server-form" @submit.prevent="submit">
      <h2 id="rule-dialog-title" class="appearance-title">{{ title }}</h2>
      <fieldset v-if="mode === 'rule'" class="field-group server-form" :disabled="store.changing">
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
              <option v-for="group in store.collections" :key="group.id" :value="group.id">{{ group.name }}</option>
            </select>
          </label>
        </div>
        <label class="server-field preference-label" for="rule-comment">{{ text.comment }}
          <textarea id="rule-comment" v-model="comment" class="server-input target-references" rows="2"></textarea>
        </label>
      </fieldset>
      <label v-else-if="mode === 'collection'" class="server-field preference-label" for="collection-name">{{ text.collectionName }}
        <input id="collection-name" v-model="name" class="server-input" type="text" required autofocus :disabled="store.changing" />
      </label>
      <p v-else-if="mode === 'deleteCollection'" class="field-hint">{{ text.collectionEffect }}</p>
      <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
      <div class="server-actions">
        <button type="button" class="ui-button action-button" :autofocus="deleting" :disabled="store.changing"
          @click="$emit('close')">{{ actions.cancel }}</button>
        <button v-if="deleting" type="submit" class="ui-button action-button action-danger" data-confirm-delete
          :disabled="store.changing">{{ text.remove }}</button>
        <button v-else type="submit" :id="mode === 'rule' ? 'rule-submit' : 'collection-submit'"
          class="ui-button action-button action-primary" :disabled="store.changing || !(mode === 'rule' ? value.trim() && !invalidSender : name.trim())">
          {{ text.save }}
        </button>
      </div>
    </form>
  </dialog>
</template>
