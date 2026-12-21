<script setup lang="ts">
import { computed, ref } from 'vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { useMatchesStore } from '../stores/matches.ts';

const emit = defineEmits<{ toggle: []; marked: [] }>();
const store = useMatchesStore();
const tab = store.active;
const count = computed(() => store.tabCount(tab.filters));
const confirm = ref(false);
const busy = ref(false);
const error = ref('');
const label = 'Отметить все совпадения вкладки как просмотренные';

async function markAll() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await store.markAllViewed();
    confirm.value = false;
    if (store.active === tab) emit('marked');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось отметить совпадения.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="read-actions">
    <button type="button" class="ui-button action-button unread-toggle" :aria-pressed="!!tab.filters.unreadOnly"
      aria-label="Только непросмотренные" title="Только непросмотренные" @click="emit('toggle')">
      <ActionIcon name="unread" /><span>Непросмотренные</span>
    </button>
    <button type="button" class="ui-button action-button mark-all" :aria-label="label" :title="label"
      aria-haspopup="dialog" :disabled="busy || count === '0'" @click="error = ''; confirm = true">
      <ActionIcon name="readAll" />
    </button>
    <DetailDialog v-model="confirm" title="Отметить все как просмотренные?">
      <p>На вкладке «{{ tab.title }}» будут отмечены все совпадения по текущим фильтрам на всех страницах.</p>
      <p v-if="count !== null">Непросмотренных сейчас — <strong>{{ count }}</strong></p>
      <p class="field-hint">Эти сообщения станут просмотренными и на других вкладках. Отменить действие нельзя.</p>
      <p v-if="error" class="server-error" role="alert">{{ error }}</p>
      <div class="confirm-actions">
        <button class="ui-button action-button" :disabled="busy" @click="confirm = false">Отмена</button>
        <button class="ui-button action-button action-primary" :disabled="busy || count === '0'" @click="markAll">
          {{ busy ? 'Отмечаем…' : 'Отметить все' }}
        </button>
      </div>
    </DetailDialog>
  </div>
</template>

<style scoped>
.read-actions, .confirm-actions { display: flex; align-items: center; gap: 4px; }
.confirm-actions { justify-content: flex-end; margin-top: 16px; flex-wrap: wrap; gap: 8px; }
.unread-toggle[aria-pressed="true"] { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
p { margin: 0 0 10px; }
@container telegram-panel (max-width: 68rem) {
  .unread-toggle span { display: none; }
}
</style>
