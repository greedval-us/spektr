<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import { rulesText as text } from '../../../resources/rules.js';

defineProps<{ kind: 'rule' | 'collection'; name: string; busy: boolean }>();
defineEmits<{ edit: []; remove: [] }>();
</script>

<template>
  <div class="target-actions">
    <button v-bind="{ ['data-' + kind + '-edit']: '' }" type="button" class="ui-button tool-icon"
      data-row-action="primary" :title="kind === 'rule' ? text.edit : text.rename"
      :aria-label="(kind === 'rule' ? text.edit : text.rename) + ' · ' + name" :disabled="busy" @click="$emit('edit')">
      <ActionIcon name="edit" />
    </button>
    <button v-bind="{ ['data-' + kind + '-delete']: '' }" type="button" class="ui-button tool-icon"
      data-row-action="remove" :title="text.remove" :aria-label="text.remove + ' · ' + name" :disabled="busy" @click="$emit('remove')">
      <ActionIcon name="remove" />
    </button>
  </div>
</template>
