<script setup lang="ts">
import { inspectDraft } from '../importDraft.ts';
import ExpandableText from '../../../shared/ExpandableText.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { computed, ref, watch } from 'vue';
import { targetFailurePageSize as pageSize } from '../../../config/workspace.js';
import { importText } from '../../../resources/targets.js';
import { useTargetImportStore } from '../stores/targetImport.ts';
import GroupPagination from '../../../shared/GroupPagination.vue';

defineEmits<{ 'show-queue': [] }>();
const form = useTargetImportStore();
const preview = computed(() => inspectDraft(form.draft));

function cleanDraft() {
  if (preview.value) form.draft = [...preview.value.references].join('\n');
}

const visible = ref(false);
const page = ref(1);
const failures = computed(() => form.result?.failures ?? []);
const visibleFailures = computed(() => failures.value.slice((page.value - 1) * pageSize, page.value * pageSize));
watch(failures, () => { page.value = 1; visible.value = false; });
</script>

<template>
  <form class="workspace-form" @submit.prevent="form.submit">
    <label class="preference-label" for="target-reference">{{ importText.title }}</label>
    <p id="target-input-hint" class="field-hint">{{ importText.hint }}</p>
    <textarea id="target-reference" v-model="form.draft" class="server-input target-references" rows="4"
      :placeholder="importText.example" aria-describedby="target-input-hint"
      autocomplete="off" autocapitalize="off" :spellcheck="false" :readonly="form.submitting" required></textarea>
    <p v-if="!preview" class="field-hint server-error" role="alert">{{ importText.tooLarge }}</p>
    <div v-else-if="preview.references.size" class="target-actions field-hint" aria-live="polite">
      <span>{{ importText.unique }} — {{ preview.references.size }}</span>
      <template v-if="preview.duplicates">
        <span>· {{ importText.repeats }} — {{ preview.duplicates }}</span>
        <button type="button" class="ui-button action-button" :disabled="form.submitting"
          @click="cleanDraft">{{ importText.clean }}</button>
      </template>
    </div>
    <div class="server-actions">
      <button id="add-target" type="submit" class="ui-button action-button action-primary"
        :disabled="form.submitting || !preview?.references.size">
        {{ form.submitting ? importText.submitting : importText.submit }}
      </button>
      <button v-if="form.result?.accepted || form.result?.duplicates" id="show-queue" type="button" class="ui-button action-button"
        @click="$emit('show-queue')">{{ importText.showQueue }}</button>
    </div>
    <p v-if="form.result" role="status" class="field-hint import-summary">
      {{ importText.summary(form.result) }}
    </p>
    <p v-if="form.error || form.result?.interrupted" role="alert" class="field-hint server-error">{{ form.error || form.result?.interrupted }}</p>
    <button v-if="failures.length" type="button" class="ui-button action-button import-errors-open"
      aria-haspopup="dialog" @click="visible = true">{{ importText.failures(failures.length) }}</button>
    <DetailDialog v-if="failures.length" v-model="visible" class="target-import-errors" :title="importText.failures(failures.length)">
      <GroupPagination scope="target-failures" :label="importText.failurePages" :page="page"
        :has-next="page * pageSize < failures.length" @navigate="page += $event === 'next' ? 1 : -1" />
      <ul>
        <li v-for="item in visibleFailures" :key="item.line"><ExpandableText :text="importText.failure(item)" /></li>
      </ul>
    </DetailDialog>
  </form>
</template>
