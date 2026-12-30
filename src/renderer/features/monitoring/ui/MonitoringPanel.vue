<script setup lang="ts">
import SearchField from '../../../shared/SearchField.vue';
import { navigateRows } from '../../../shared/rowNavigation.ts';
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { ref } from 'vue';
import { monitoringPageSize as size } from '../../../config/workspace.js';
import GroupPagination from '../../../shared/GroupPagination.vue';
import ActivityPanel from './ActivityPanel.vue';
import { useMonitoring } from '../useMonitoring.ts';
import { duration } from '../discussionLag.ts';
import CollectionLatency from './CollectionLatency.vue';
import DiscussionCoverage from './DiscussionCoverage.vue';
import MonitorSource from './MonitorSource.vue';
import UnavailableGroups from './UnavailableGroups.vue';

const { report, metrics, search, offset, busy, notice, error, noticeSource, command, refresh } = useMonitoring();
const expanded = ref(false);
const registryOpen = ref(false);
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
          <section v-if="metrics.delivery" class="delivery-goal" aria-label="Срок сбора по времени публикации">
            <div>
              <b>Свежие комментарии · цель 100% за 30 минут</b>
              <span v-if="!metrics.delivery.period">С запуска ещё не прошло 30 минут</span>
              <span v-else-if="!metrics.delivery.count">Нет сохранённых комментариев</span>
              <span v-else :class="metrics.delivery.onTime === metrics.delivery.count ? 'met' : 'below'">
                {{ metrics.delivery.share }} · {{ metrics.delivery.onTime }} из {{ metrics.delivery.count }}
              </span>
            </div>
            <p v-if="metrics.delivery.period" class="field-hint">
              Публикации за {{ metrics.delivery.period }}{{ metrics.delivery.partial ? ' · неполный час с запуска' : '' }}
            </p>
            <dl v-if="metrics.delivery.count">
              <div><dt>Активных веток</dt><dd>{{ metrics.delivery.activeThreads }}</dd></div>
              <div><dt>Максимум</dt><dd>{{ duration(metrics.delivery.maximumMs, 3) }}</dd></div>
              <div><dt>Свыше 30 минут</dt><dd>{{ metrics.delivery.count - metrics.delivery.onTime }}</dd></div>
            </dl>
            <p class="field-hint">Учитываются сохранённые комментарии ко всем постам, опубликованные от 90 до 30 минут назад.
              Поздние поступления меняют результат. Полноту сбора этот показатель не подтверждает.</p>
            <template v-for="miss in metrics.delivery.misses" :key="miss.period">
              <b>Свыше {{ miss.period }} · {{ miss.total }}</b>
              <dl>
                <div><dt>Пауза сессии</dt><dd>{{ miss.waiting }}</dd></div>
                <div><dt>Без проверки обсуждения</dt><dd>{{ miss.unchecked }}</dd></div>
                <div><dt>Причина неизвестна</dt><dd>{{ miss.unknown }}</dd></div>
              </dl>
            </template>
            <p v-if="metrics.delivery.misses.length" class="field-hint">
              Для каждого срока учитывается пауза на весь срок с публикации или отсутствие успешной проверки группы за это время.
              Проверка одной ветки не охватывает всю группу.
            </p>
          </section>
          <section v-if="metrics.goal" class="delivery-goal" aria-label="Скорость сбора комментариев">
            <div>
              <b>Комментарии за час · цель P95 ≤ 5 мин</b>
              <span v-if="metrics.goal.met == null">Нет замеров за час</span>
              <span v-else :class="metrics.goal.met ? 'met' : 'below'">
                {{ metrics.goal.share }} · {{ metrics.goal.counts }} · {{ metrics.goal.met ? 'Цель достигнута' : 'Ниже цели' }}
              </span>
            </div>
            <p class="field-hint">Цель — обнаружить не менее 95% комментариев за 5 минут с публикации. Учтены сохранённые комментарии, обнаруженные за час, включая догрузку истории.</p>
          </section>
          <section v-if="metrics.fresh?.count" class="delivery-goal" aria-label="Задержка свежих комментариев">
            <div>
              <b>Свежие комментарии за час</b>
            </div>
            <dl>
              <div><dt>За 5 минут</dt><dd>{{ metrics.fresh.onTime }} из {{ metrics.fresh.count }}</dd></div>
              <div><dt>P95</dt><dd>{{ duration(metrics.fresh.p95Ms, 3) }}</dd></div>
              <div><dt>P99</dt><dd>{{ duration(metrics.fresh.p99Ms, 3) }}</dd></div>
              <div><dt>Максимум</dt><dd>{{ duration(metrics.fresh.maximumMs, 3) }}</dd></div>
            </dl>
            <p class="field-hint">Только опубликованные и обнаруженные за последний час. P99 — задержка, в которую уложились 99% этих комментариев.</p>
          </section>
          <DiscussionCoverage v-if="metrics.coverage" :data="metrics.coverage" />
          <dl>
            <div v-for="[name, value] in metrics.details" :key="name">
              <dt>{{ name }}</dt><dd>{{ value }}</dd>
            </div>
          </dl>
          <p v-if="metrics.resources" class="field-hint">{{ metrics.resources }} Ограничения Telegram действуют независимо.</p>
          <p class="field-hint">Проверки с момента подключения включают повторы. Запросы — за последний успешный обход. Поиск влияет только на статистику источников.</p>
          <CollectionLatency :report="report" />
          <template v-if="metrics.reads.length">
            <strong>Чтение страниц Telegram</strong>
            <dl aria-label="Чтение страниц Telegram">
              <div v-for="[name, value] in metrics.reads" :key="name">
                <dt>{{ name }}</dt><dd>{{ value }}</dd>
              </div>
            </dl>
            <p class="field-hint">Сумма по активным сессиям с момента подключения. Повторная страница совпадает с предыдущей по тому же запросу.</p>
          </template>
          <template v-if="metrics.requests.length">
            <strong>Запросы по задачам</strong>
            <dl aria-label="Запросы по задачам">
              <div v-for="[name, value] in metrics.requests" :key="name">
                <dt>{{ name }}</dt><dd>{{ value }}</dd>
              </div>
            </dl>
            <p class="field-hint">Учтено активных сессий · {{ metrics.usageScope }}. Счётчики ведутся с момента подключения. Ручные проверки и проверки связи видны в диагностике сессии.</p>
          </template>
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
      <SearchField v-model="search" maxlength="120" aria-label="Поиск источника"
        placeholder="Сессия, название, имя или ID чата" />
      <button class="ui-button tool-icon" title="Обновить" aria-label="Обновить" :disabled="busy"><ActionIcon name="refresh" /></button>
      <button v-if="report?.accessRegistry" class="ui-button action-button" type="button" aria-haspopup="dialog"
        @click="registryOpen = true">Недоступные группы</button>
      <GroupPagination v-if="report" scope="monitor" label="Страницы источников" :page="offset / size + 1"
        :has-next="offset + report.sources.length < report.total" :busy="busy"
        @navigate="refresh(offset + ($event === 'next' ? size : -size))" />
    </form>
    <UnavailableGroups v-if="registryOpen" v-model="registryOpen" />
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <p v-else-if="notice" role="status">{{ notice }}</p>
    <p v-else-if="!report" role="status">Загружаем источники…</p>
    <p v-if="report && !report.sources.length" class="field-hint">Источники не найдены. Проверьте поиск и синхронизацию групп.</p>
    <div v-if="report?.sources.length" :key="offset" class="result-pane monitor-results" @keydown="navigateRows" :aria-busy="busy" role="region" aria-label="Источники" tabindex="0">
      <MonitorSource v-for="row in report.sources" :key="[row.accountName, row.userId, row.chatId].join(':')"
        :row="row" :busy="busy" @command="command(row, $event)">
        <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
        <p v-else-if="notice && noticeSource === [row.accountName, row.userId, row.chatId].join(':')" role="status">{{ notice }}</p>
      </MonitorSource>
    </div>
  </div>
</template>

<style scoped>
.monitor { display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 0; font-size: var(--type-control); }
.monitor > :not(.result-pane) { flex: none; }
.monitor p, .monitor dl, .monitor dd { margin: 0; }
.monitor-stats { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 12px;
  background: var(--canvas); padding: 6px 10px; border-radius: var(--radius-control); }
.monitor-toggle { color: var(--accent); margin-inline-start: auto; }
.monitor-stats > dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.monitor-stats dl > div { display: flex; gap: 6px; flex-wrap: wrap; align-items: baseline; }
.monitor-stats dt { color: var(--muted); }
.monitor-stats dd { font-weight: 650; font-variant-numeric: tabular-nums; }
#monitor-details { display: grid; gap: 8px; }
.monitor-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.monitor-tools .search-field { flex: 1 1 16rem; min-width: 0; }
#monitor-details dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 8px; }
#monitor-details dl > div { display: grid; gap: 3px; }
#monitor-details strong { padding-top: 7px; border-top: 1px solid var(--line); }

.monitor-stats > dl > div { flex-direction: row-reverse; justify-content: end; gap: 0 6px; }
@container telegram-panel (max-width: 46em) {
  .monitor-stats > dl > div { flex-direction: column-reverse; }
}
.monitor-stats > dl > div > dd { font-size: calc(1.18rem * var(--text-scale)); }
@container telegram-panel (max-width: 36rem) {
  .monitor-stats > dl { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .monitor-tools .search-field { flex-basis: 6rem; }
  .monitor-stats dt { font-size: .9em; }
  .monitor-stats > dl > div > dd { font-size: 1.05em; }
}
@container telegram-panel (max-width: 20em) {
  /* Let the panel scroll as a unit when the summary leaves little room for sources. */
  .monitor { flex: none; }
  .monitor-results { overflow: visible; }
  .monitor-stats { gap: 4px; padding: 6px; }
  .monitor-stats > dl { gap: 4px; }
}
@container telegram-panel (max-width: 15em) {
  .monitor-stats > dl { grid-template-columns: minmax(0, 1fr); }
  .monitor-stats > dl > div { flex-direction: row-reverse; justify-content: flex-end; gap: 0 6px; }
}
</style>
