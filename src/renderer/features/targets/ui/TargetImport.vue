<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { targetFailurePageSize as pageSize } from '../../../config/workspace.js';
import { importText } from '../../../resources/targets.js';
import { useTargetImportStore } from '../stores/targetImport.ts';
import GroupPagination from '../../../shared/GroupPagination.vue';

defineEmits<{ 'show-queue': [] }>();
const form = useTargetImportStore();
const page = ref(1);
const failures = computed(() => form.result?.failures ?? []);
const visibleFailures = computed(() => failures.value.slice((page.value - 1) * pageSize, page.value * pageSize));
watch(failures, () => { page.value = 1; });
</script>

<template>
  <form class="workspace-form" @submit.prevent="form.submit">
    <label class="preference-label" for="target-reference">{{ importText.title }}</label>
    <p id="target-input-hint" class="field-hint">{{ importText.hint }}</p>
    <textarea id="target-reference" v-model="form.draft" class="server-input target-references" rows="6"
      :placeholder="importText.example" aria-describedby="target-input-hint"
      autocomplete="off" autocapitalize="off" :spellcheck="false" :readonly="form.submitting" required></textarea>
    <div class="server-actions">
      <button id="add-target" type="submit" class="ui-button action-button action-primary"
        :disabled="form.submitting || !form.draft.trim()">
        {{ form.submitting ? importText.submitting : importText.submit }}
      </button>
      <button v-if="form.result?.accepted" id="show-queue" type="button" class="ui-button action-button"
        @click="$emit('show-queue')">{{ importText.showQueue }}</button>
    </div>
    <p v-if="form.result" role="status" class="field-hint">
      {{ importText.summary(form.result) }}
    </p>
    <p v-if="form.error || form.result?.interrupted" role="alert" class="field-hint server-error">{{ form.error || form.result?.interrupted }}</p>
    <details v-if="failures.length" class="target-import-errors field-hint">
      <summary>{{ importText.failures(failures.length) }}</summary>
      <GroupPagination scope="target-failures" :label="importText.failurePages" :page="page"
        :has-next="page * pageSize < failures.length" @navigate="page += $event === 'next' ? 1 : -1" />
      <ul>
        <li v-for="item in visibleFailures" :key="item.line">{{ importText.failure(item) }}</li>
      </ul>
    </details>
  </form>
</template>
