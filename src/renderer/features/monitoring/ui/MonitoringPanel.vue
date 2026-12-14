<script setup lang="ts">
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

const modes = { all: 'Сообщения и комментарии', messages: 'Только сообщения', comments: 'Только комментарии', off: 'Не собирать' };
</script>

<template>
  <div class="monitor">
    <ActivityPanel />
    <dl v-if="report" class="monitor-stats">
      <div v-for="[name, value] in metrics" :key="name">
        <dt>{{ name }}</dt><dd>{{ value }}</dd>
      </div>
    </dl>
    <p class="field-hint">Проверки всех сессий с момента подключения, включая повторы. Запросы за последний успешный обход.
      Статистика источников учитывает поиск и включает группы и каналы из списков участия.</p>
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
    </form>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <p v-else-if="notice" role="status">{{ notice }}</p>
    <p v-else-if="!report" role="status">Загружаем источники…</p>
    <p v-if="report && !report.sources.length" class="field-hint">Источники не найдены. Проверьте поиск и синхронизацию групп.</p>
    <article v-for="row in report?.sources" :key="[row.accountName, row.userId, row.chatId].join(':')" class="monitor-row">
      <div class="monitor-source">
        <strong>{{ row.title || row.chatId }}</strong>
        <span>{{ row.accountName }} · {{ row.chatId }}</span>
        <span>{{ row.scenario || 'Все правила' }}</span>
        <strong v-if="row.conflict" class="settings-error">У канала и группы обсуждений разные коллекции. Комментарии исключены.</strong>
      </div>
      <div class="monitor-source">
        <strong>{{ readingLabel(row.state) || 'Нет данных' }}</strong>
        <span v-if="row.commentsState">Комментарии · {{ readingLabel(row.commentsState) }}</span>
        <span v-if="row.historyCursor">Позиция основной истории · ID {{ row.historyCursor }}</span>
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
            @click="command(row, 'check')">Проверить сейчас</button>
          <button v-if="row.pending || row.exhausted" type="button" class="ui-button action-button"
            :disabled="busy || ['offline', 'no_rules'].includes(row.state)" @click="command(row, 'retry')">Повторить пропуски</button>
        </div>
      </div>
    </article>
    <div v-if="report && report.total > 50" class="monitor-tools">
      <button type="button" class="ui-button action-button" :disabled="busy || !offset" @click="refresh(offset - 50)">Назад</button>
      <span>{{ offset + 1 }}–{{ offset + report.sources.length }} из {{ report.total }}</span>
      <button type="button" class="ui-button action-button" :disabled="busy || offset + 50 >= report.total"
        @click="refresh(offset + 50)">Далее</button>
    </div>
  </div>
</template>

<style scoped>
.monitor { display: grid; gap: 14px; min-width: 0; font-size: var(--type-control); }
.monitor p, .monitor dl, .monitor dd { margin: 0; }
.monitor-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 16px;
  background: var(--canvas); padding: 16px; border-radius: 10px; }
.monitor-stats dt, .monitor-source span { color: var(--muted); }
.monitor-stats dd { font-size: 1.35em; font-weight: 620; font-variant-numeric: tabular-nums; }
.monitor-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.monitor-tools input { flex: 1 1 16rem; min-width: 0; }
.monitor-row { border-top: 1px solid var(--line); padding-top: 14px; display: grid; align-items: center;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 12px; }
.monitor-source { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; user-select: text; }
.monitor-source select { min-width: 0; width: 100%; }
</style>
