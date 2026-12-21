<script setup lang="ts">
import { computed, ref } from 'vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { useMatchesStore } from '../stores/matches.ts';

const store = useMatchesStore();
const count = computed(() => store.tabCount(store.filters));
const disabled = computed(() => store.readBusy || count.value === '0' && !store.items.some(item => !item.viewed));
const confirming = ref(false);
const error = ref('');

async function markAll() {
  if (disabled.value) return;
  error.value = '';
  try {
    await store.markAllViewed();
    confirming.value = false;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось отметить совпадения. Повторите попытку.';
  }
}
</script>

<template>
  <button type="button" class="ui-button action-button mark-all" aria-label="Прочитать все"
    title="Прочитать все на вкладке" aria-haspopup="dialog" :disabled="disabled"
    @click="error = ''; confirming = true">
    <ActionIcon name="readAll" /><span>Прочитать все</span>
  </button>
  <DetailDialog v-model="confirming" title="Прочитать все на вкладке?">
    <p>Все совпадения на вкладке «{{ store.active.title }}» по текущим фильтрам станут прочитанными на всех страницах.</p>
    <p v-if="count !== null && count !== '0'">Непрочитанных — <strong>{{ count }}</strong></p>
    <p class="field-hint">Отметки будут видны и на других вкладках. Чтобы снять отметку, нажмите двойную галочку в строке.</p>
    <p v-if="error" class="server-error" role="alert">{{ error }}</p>
    <div class="confirm-actions">
      <button type="button" class="ui-button action-button" :disabled="store.readBusy" @click="confirming = false">Отмена</button>
      <button type="button" class="ui-button action-button action-primary" :disabled="disabled" @click="markAll">
        {{ store.readBusy ? 'Отмечаем…' : 'Прочитать все' }}
      </button>
    </div>
  </DetailDialog>
</template>

<style scoped>
.mark-all { margin-inline-start: auto; gap: 6px; }
.confirm-actions { display: flex; justify-content: flex-end; margin-top: 16px; flex-wrap: wrap; gap: 8px; }
p { margin: 0 0 10px; }
@container telegram-panel (max-width: 24rem) {
  .mark-all span { display: none; }
  .mark-all { padding-inline: 8px; }
}
</style>
