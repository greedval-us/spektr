<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { ref } from 'vue';
import { monitoringPageSize as size } from '../../../config/workspace.js';
import GroupPagination from '../../../shared/GroupPagination.vue';
import ActivityPanel from './ActivityPanel.vue';
import { useMonitoring } from '../useMonitoring.ts';
import MonitorSource from './MonitorSource.vue';

const { report, metrics, search, offset, busy, notice, error, noticeSource, command, refresh } = useMonitoring();
const expanded = ref(false);
</script>

<template>
  <div class="monitor">
    <ActivityPanel />
    <div v-if="report" class="monitor-stats">
      <dl>
        <div v-for="[name, value] in metrics.summary" :key="name">
          <dt>{{ name }}</dt><dd>{{ value }}</dd>
        </div>
      </dl>
      <button class="ui-button tool-icon monitor-toggle" type="button" aria-haspopup="dialog"
        title="Статистика сбора" aria-label="Статистика сбора" @click="expanded = true"><ActionIcon name="chart" /></button>
      <DetailDialog v-if="expanded" v-model="expanded" title="Статистика сбора" wide>
        <div id="monitor-details">
          <dl>
            <div v-for="[name, value] in metrics.details" :key="name">
              <dt>{{ name }}</dt><dd>{{ value }}</dd>
            </div>
          </dl>
          <p class="field-hint">Проверки с момента подключения включают повторы. Запросы — за последний успешный обход. Поиск влияет только на статистику источников.</p>
          <template v-for="queue in metrics.queues" :key="queue.title">
            <strong>{{ queue.title }}{{ queue.paused ? ' · перегрузка' : '' }}</strong>
            <dl :aria-label="queue.title">
              <div v-for="[name, value] in queue.details" :key="name">
                <dt>{{ name }}</dt><dd>{{ value }}</dd>
              </div>
            </dl>
          </template>
          <p v-if="metrics.queues.length" class="field-hint">В работе учтены ожидающие и выполняемые записи. Счётчики накоплены с запуска сервера.</p>
        </div>
      </DetailDialog>
    </div>
    <p v-if="metrics.queues.some(queue => queue.paused)" role="status" class="settings-error">
      Запись в базу отстаёт. Сервер автоматически продолжит чтение истории, когда очередь сократится.
    </p>
    <p v-if="report?.incomplete" role="status" class="settings-error">
      Проверка не завершена для {{ report.incomplete }} из {{ report.total }} источников.
      Проверьте состояние сессий, истории и комментариев.
    </p>
    <p v-if="report?.rulesStale" role="alert" class="settings-error">
      Правила не синхронизированы. На сервере активна версия {{ report.activeRevision || '—' }}, в базе {{ report.rulesRevision || '—' }}.
    </p>
    <form class="monitor-tools" @submit.prevent="refresh()">
      <input v-model="search" class="server-input" type="search" maxlength="120" aria-label="Поиск источника"
        placeholder="Сессия, название, имя или ID чата" />
      <button class="ui-button tool-icon" title="Обновить" aria-label="Обновить" :disabled="busy"><ActionIcon name="refresh" /></button>
      <GroupPagination v-if="report" scope="monitor" label="Страницы источников" :page="offset / size + 1"
        :has-next="offset + report.sources.length < report.total" :busy="busy"
        @navigate="refresh(offset + ($event === 'next' ? size : -size))" />
    </form>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <p v-else-if="notice" role="status">{{ notice }}</p>
    <p v-else-if="!report" role="status">Загружаем источники…</p>
    <p v-if="report && !report.sources.length" class="field-hint">Источники не найдены. Проверьте поиск и синхронизацию групп.</p>
    <div v-if="report?.sources.length" :key="offset" class="result-pane monitor-results" :aria-busy="busy" role="region" aria-label="Источники" tabindex="0">
      <MonitorSource v-for="row in report.sources" :key="[row.accountName, row.userId, row.chatId].join(':')"
        :row="row" :busy="busy" @command="command(row, $event)">
        <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
        <p v-else-if="notice && noticeSource === [row.accountName, row.userId, row.chatId].join(':')" role="status">{{ notice }}</p>
      </MonitorSource>
    </div>
  </div>
</template>

<style scoped>
.monitor { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; font-size: var(--type-control); }
.monitor > :not(.result-pane) { flex: none; }
.monitor p, .monitor dl, .monitor dd { margin: 0; }
.monitor-stats { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 12px;
  background: var(--canvas); padding: 6px 10px; border-radius: var(--radius-control); }
.monitor-toggle { color: var(--accent); margin-inline-start: auto; }
.monitor-stats > dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.monitor-stats dl > div { display: flex; gap: 6px; flex-wrap: wrap; align-items: baseline; }
.monitor-stats dt { color: var(--muted); }
.monitor-stats dd { font-weight: 650; font-variant-numeric: tabular-nums; }
#monitor-details { display: grid; gap: 14px; }
.monitor-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.monitor-tools input { flex: 1 1 16rem; min-width: 0; }
#monitor-details dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 12px; }
#monitor-details dl > div { display: grid; gap: 3px; }
#monitor-details strong { padding-top: 12px; border-top: 1px solid var(--line); }

.monitor-stats > dl > div { flex-direction: column-reverse; gap: 1px; }
.monitor-stats > dl > div > dd { font-size: calc(1.18rem * var(--text-scale)); }
@container telegram-panel (max-width: 36rem) {
  .monitor-stats > dl { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .monitor-tools input { flex-basis: 7rem; }
  .monitor-stats dt { font-size: .9em; }
  .monitor-stats > dl > div > dd { font-size: 1.05em; }
}
@container telegram-panel (max-width: 15rem) {
  .monitor-stats > dl { grid-template-columns: minmax(0, 1fr); }
}
</style>
