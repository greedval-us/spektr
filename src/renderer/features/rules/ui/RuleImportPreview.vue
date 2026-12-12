<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import type { ImportedRule } from '../ruleImportRows.ts';
import { rulePreviewPageSize as pageSize } from '../../../config/workspace.js';
import { importText as text } from '../../../resources/ruleImport.js';
import { rulesText } from '../../../resources/rules.js';
import GroupPagination from '../../../shared/GroupPagination.vue';

type PreviewRow = Pick<ImportedRule, 'row' | 'priority' | 'comment'> & Partial<Record<ImportedRule['kind'], string>>;
const props = defineProps<{ rules: ImportedRule[] }>();
const rows = computed(() => {
  const byRow = new Map<number, PreviewRow>();
  for (const { row, kind, value, priority, comment } of props.rules) {
    const item = byRow.get(row) ?? { row, priority, comment };
    item[kind] = value;
    byRow.set(row, item);
  }
  return [...byRow.values()];
});
const page = ref(1);
const viewport = useTemplateRef('viewport');
const offset = computed(() => (page.value - 1) * pageSize);
const visibleRows = computed(() => rows.value.slice(offset.value, offset.value + pageSize));

function navigate(direction: string) {
  page.value += direction === 'next' ? 1 : -1;
  if (viewport.value) viewport.value.scrollTop = 0;
}
</script>

<template>
  <div class="rule-preview">
    <div class="workspace-heading-row">
      <h3 id="rule-preview-title">{{ text.previewTitle(rows.length) }}</h3>
      <GroupPagination scope="rule-preview" :label="text.previewPages" :page="page"
        :has-next="offset + pageSize < rows.length" @navigate="navigate" />
    </div>
    <div ref="viewport" class="rule-preview-scroll" role="region" tabindex="0" aria-labelledby="rule-preview-title">
      <table id="rule-import-preview" class="rule-preview-table" aria-labelledby="rule-preview-title">
        <colgroup><col class="preview-row-number"><col><col class="preview-id"><col class="preview-priority"><col></colgroup>
        <thead>
          <tr>
            <th scope="col">{{ text.sourceRow }}</th><th scope="col">{{ rulesText.phrase }}</th>
            <th scope="col">{{ rulesText.sender }}</th><th scope="col">{{ rulesText.priority }}</th>
            <th scope="col">{{ rulesText.comment }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in visibleRows" :key="item.row">
            <th scope="row">{{ item.row }}</th>
            <td>{{ item.phrase || '—' }}</td><td>{{ item.sender || '—' }}</td>
            <td>{{ item.priority }}</td><td>{{ item.comment || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
