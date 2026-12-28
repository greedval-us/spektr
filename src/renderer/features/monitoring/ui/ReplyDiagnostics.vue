<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import { useCaptureApi } from '../../../api/desktop.ts';
import { dispositionLabel, queueStateLabel, reviewTime, scheduledReply } from '../collectionStatus.ts';
import { checkLabel } from '../../../resources/replyDiagnostics.ts';
import { healthTime, replyReasonLabel } from '../../../resources/sessionHealth.ts';
import type { Source } from '../useMonitoring.ts';

const props = defineProps<{ row: Source }>();
const api = useCaptureApi();
const page = shallowRef<Awaited<ReturnType<typeof api.listDeferredReplies>>>();
const cursors = shallowRef([0]);
const loading = ref(false);
const error = ref('');

async function load(path = cursors.value) {
  if (loading.value) return;
  loading.value = true;
  error.value = '';
  try {
    const { accountName, userId, chatId } = props.row;
    page.value = await api.listDeferredReplies({ accountName, userId, chatId, afterId: path.at(-1) ?? 0 });
    cursors.value = path;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось получить диагностику';
  } finally {
    loading.value = false;
  }
}
onMounted(() => load());
</script>

<template>
  <section aria-label="Проверки отложенных сообщений" :aria-busy="loading">
    <header>
      <strong>Последняя проверка каждого сообщения</strong>
      <button type="button" class="ui-button" :disabled="loading" @click="load()">Обновить</button>
    </header>
    <span v-if="error" role="alert" class="settings-error">{{ error }}</span>
    <span v-else-if="loading" role="status">Получаем диагностику…</span>
    <span v-else-if="!page?.items.length">На этой странице записей больше нет.</span>
    <ul v-if="page?.items.length" :key="cursors.length">
      <li v-for="item in page.items" :key="item.messageId">
        <b>Сообщение {{ item.messageId }}{{ item.edited ? ' · правка' : '' }}</b>
        <span v-if="item.parentId">ID исходного сообщения {{ item.parentId }}</span>
        <span v-if="item.rootId && item.rootId !== item.parentId">Начало ветки ID {{ item.rootId }}</span>
        <small v-if="item.relatedReplies">Проверок с этим исходным сообщением, включая текущую · {{ item.relatedReplies }}</small>
        <span>{{ replyReasonLabel(item.reason) }}</span>
        <small v-if="queueStateLabel(item.queueState)">Очередь · {{ queueStateLabel(item.queueState) }}</small>
        <small v-else-if="dispositionLabel(item.disposition)">Статус · {{ dispositionLabel(item.disposition) }}</small>
        <span>{{ checkLabel(item.stage, item.result) }} <code v-if="item.rpc">{{ item.rpc }}</code></span>
        <small>Попыток {{ item.attempts }}<template v-if="item.checkedAt"> · Проверено {{ healthTime(item.checkedAt) }}</template></small>
        <small v-if="scheduledReply(row, item)">Повтор с {{ healthTime(item.retryAt) }}</small>
        <small v-else-if="reviewTime(item, row)">Разовая проверка возможна с {{ reviewTime(item, row) }}</small>
      </li>
    </ul>
    <footer v-if="page && (page.hasMore || cursors.length > 1)">
      <button class="ui-button" type="button" :disabled="loading || cursors.length === 1"
        @click="load(cursors.slice(0, -1))">Назад</button>
      <span>Страница {{ cursors.length }}</span>
      <button class="ui-button" type="button" :disabled="loading || !page.hasMore"
        @click="load([...cursors, page.items.at(-1)?.messageId ?? 0])">Далее</button>
    </footer>
  </section>
</template>

<style scoped>
section, li { display: grid; gap: 5px; overflow-wrap: anywhere; }
header, footer { display: flex; align-items: center; gap: 8px; justify-content: space-between; flex-wrap: wrap; }
ul { list-style: none; padding: 0 9px; margin: 4px 0; background: var(--canvas); border-radius: 9px; }
li { padding: 7px 0; font-variant-numeric: tabular-nums; }
li + li { border-top: 1px solid var(--line); }
small { color: var(--muted); }
code { overflow-wrap: anywhere; }
</style>
