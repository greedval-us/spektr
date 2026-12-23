<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import type { ImportedRule } from '../ruleImportRows.ts';
import { rulePreviewPageSize as pageSize } from '../../../config/workspace.js';
import { importText as text } from '../../../resources/ruleImport.js';
import { rulesText } from '../../../resources/rules.js';
import ExpandableText from '../../../shared/ExpandableText.vue';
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
  void nextTick(() => viewport.value?.scrollIntoView({ block: 'start' }));
}
</script>

<template>
  <div ref="viewport" class="import-preview">
    <div class="workspace-heading-row">
      <h3 id="rule-preview-title">{{ text.previewTitle(rows.length) }}</h3>
      <GroupPagination scope="rule-preview" :label="text.previewPages" :page="page"
        :has-next="offset + pageSize < rows.length" @navigate="navigate" />
    </div>
    <div class="rule-preview-scroll">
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
            <th scope="row" :data-title="text.sourceRow">{{ item.row }}</th>
            <td data-title="Фраза" :class="{ empty: !item.phrase }"><ExpandableText :text="item.phrase || '—'" /></td>
            <td data-title="ID" :class="{ empty: !item.sender }">{{ item.sender || '—' }}</td>
            <td :data-title="rulesText.priority">{{ item.priority }}</td>
            <td :data-title="rulesText.comment" :class="{ empty: !item.comment }"><ExpandableText :text="item.comment || '—'" /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
