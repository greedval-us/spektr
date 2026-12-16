<script setup lang="ts">
import { ref } from 'vue';
import { monitoringPageSize as size } from '../../../config/workspace.js';
import GroupPagination from '../../../shared/GroupPagination.vue';
import ActivityPanel from './ActivityPanel.vue';
import { useMonitoring } from '../useMonitoring.ts';
import { readingLabel, healthTime } from '../../../resources/sessionHealth.ts';

const { report, metrics, search, offset, busy, notice, error, command, refresh } = useMonitoring();
function changeMode(event: Event, row: Parameters<typeof command>[0]) {
  const field = event.target as HTMLSelectElement;
  const action = field.value;
  field.value = row.mode;
  command(row, action);
}

const expanded = ref(false);
const modes = { all: 'Сообщения и комментарии', messages: 'Только сообщения', comments: 'Только комментарии', off: 'Не собирать' };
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
      <button class="ui-button monitor-toggle" type="button" aria-controls="monitor-details"
        :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? 'Свернуть' : 'Подробнее' }}</button>
      <div v-show="expanded" id="monitor-details">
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
      <button class="ui-button action-button" :disabled="busy">Обновить</button>
      <GroupPagination v-if="report" scope="monitor" label="Страницы источников" :page="offset / size + 1"
        :has-next="offset + report.sources.length < report.total" :busy="busy"
        @navigate="refresh(offset + ($event === 'next' ? size : -size))" />
    </form>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <p v-else-if="notice" role="status">{{ notice }}</p>
    <p v-else-if="!report" role="status">Загружаем источники…</p>
    <p v-if="report && !report.sources.length" class="field-hint">Источники не найдены. Проверьте поиск и синхронизацию групп.</p>
    <div v-if="report?.sources.length" :key="offset" class="result-pane monitor-results" role="region" aria-label="Источники" tabindex="0">
      <article v-for="row in report.sources" :key="[row.accountName, row.userId, row.chatId].join(':')" class="monitor-row">
        <div class="monitor-source">
          <strong>{{ row.title || row.chatId }}</strong>
          <span>{{ row.accountName }} · {{ row.chatId }}</span>
          <span>{{ row.scenario || 'Все правила' }}</span>
          <strong v-if="row.conflict" class="settings-error">У канала и группы обсуждений разные коллекции. Комментарии исключены.</strong>
        </div>
        <div class="monitor-source">
          <strong>{{ readingLabel(row.state) || 'Нет данных' }}</strong>
          <span v-if="row.commentsState">Комментарии · {{ readingLabel(row.commentsState) }}</span>
          <span v-if="row.historyCursor">История · ID {{ row.historyCursor }}</span>
          <span v-if="row.checkedAt">Успешно · {{ healthTime(row.checkedAt) }}</span>
          <span v-if="row.pending || row.exhausted">В очереди {{ row.pending }} · Исчерпаны попытки {{ row.exhausted }}</span>
        </div>
        <div class="monitor-source">
          <select class="ui-select" :value="row.mode" :disabled="busy" :aria-label="'Режим сбора · ' + row.title"
            @change="changeMode($event, row)">
            <option v-for="(label, id) in modes" :key="id" :value="id">{{ label }}</option>
          </select>
          <label><input type="checkbox" :checked="!row.ignoreEdits" :disabled="busy"
            @click.prevent="command(row, row.ignoreEdits ? 'edits_on' : 'edits_off')" /> Проверять правки</label>
          <span v-if="row.paused">Действует пауза в настройках чата</span>
          <div v-else-if="row.mode !== 'off'" class="monitor-tools">
            <button class="ui-button action-button" type="button" :disabled="busy || ['offline', 'no_rules'].includes(row.state)"
              @click="command(row, 'check')">Проверить</button>
            <button v-if="row.pending || row.exhausted" type="button" class="ui-button action-button"
              :disabled="busy || ['offline', 'no_rules'].includes(row.state)" @click="command(row, 'retry')">Повторить пропуски</button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.monitor { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; font-size: var(--type-control); }
.monitor > :not(.result-pane) { flex: none; }
.monitor p, .monitor dl, .monitor dd { margin: 0; }
.monitor-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px;
  background: var(--canvas); padding: 6px 10px; border-radius: var(--radius-control); }
.monitor-toggle { min-height: 28px; color: var(--accent); }
.monitor-stats dl { display: flex; flex: 1 1 auto; flex-wrap: wrap; gap: 4px 20px; }
.monitor-stats dl > div { display: flex; gap: 6px; flex-wrap: wrap; align-items: baseline; }
.monitor-stats dt, .monitor-source span { color: var(--muted); }
.monitor-stats dd { font-weight: 650; font-variant-numeric: tabular-nums; }
#monitor-details { flex-basis: 100%; display: grid; gap: 6px; padding-block: 6px; border-top: 1px solid var(--line); }
.monitor-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.monitor-tools input { flex: 1 1 16rem; min-width: 0; }
.monitor-row { border-top: 1px solid var(--line); padding-block: 8px; display: grid; align-items: center;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 12px; }
.monitor-source { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; user-select: text; }
.monitor-source select { min-width: 0; width: 100%; }
@container telegram-panel (min-width: 31rem) {
  .monitor-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .monitor-source:last-child { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  .monitor-source select { width: auto; }
}
@container telegram-panel (min-width: 50rem) {
  .monitor-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(17rem, 1.15fr); }
  .monitor-source:last-child { grid-column: auto; }
  .monitor-source select { width: 100%; }
}
</style>
