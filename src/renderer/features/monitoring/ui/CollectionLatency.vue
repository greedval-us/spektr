<script setup lang="ts">
import { computed } from 'vue';
import { healthTime } from '../../../resources/sessionHealth.ts';
import { archiveCounts, rootSummary } from '../collectionStatus.ts';
import { discussionLag, duration } from '../discussionLag.ts';
import type { Report } from '../useMonitoring.ts';

const props = defineProps<{ report: Report }>();
const rows = computed(() => {
  const { performance: p, writes: w } = props.report;
  const series = [
    ['Сообщения', p?.messages], ['Комментарии · 5 мин', p?.comments5m],
    ['Комментарии · 1 ч', p?.comments], ['Комментарии · 24 ч', p?.comments24h], ['Догрузка свыше часа', p?.history],
    ['Очередь сообщений', w?.captures?.waiting], ['Запись сообщений', w?.captures?.duration],
    ['Очередь повторов', w?.replies?.waiting], ['Запись повторов', w?.replies?.duration],
  ] as const;
  return series.flatMap(([name, sample]) => sample?.count ? [{ name, sample }] : []);
});
const thresholds = computed(() => {
  const p = props.report.performance;
  return ([['Свыше 5 мин', p?.delayed5m], ['Свыше 15 мин', p?.delayed15m], ['Свыше 30 мин', p?.delayed30m]] as const)
    .filter(([, count]) => count != null);
});
const replyCounts = computed(() => {
  const p = props.report.performance;
  if (p?.activeReplies == null) return [];
  return [
    ['Активные проверки', p.activeReplies],
    ['Ожидают одобрения заявки', p.awaitingApprovalReplies],
    ['Без доступа к чату', p.unavailableReplies],
    ['На паузе', p.pausedReplies],
    ['Ждут разовой проверки', p.reviewWaitReplies],
    ['Попытки исчерпаны', p.exhaustedReplies],
    ...archiveCounts(p),
  ] as const;
});
</script>

<template>
  <section v-if="report.performance || rows.length" class="latency" aria-label="Задержки сбора">
    <strong>Задержки сбора</strong>
    <div v-if="rows.length" class="latency-table" role="region" aria-label="Время по этапам сбора" tabindex="0">
      <table>
        <thead>
          <tr><th>Этап</th><th>Замеров</th><th>P50</th><th>P90</th><th>P95</th><th>Макс.</th><th>Последний</th></tr>
        </thead>
        <tbody>
          <tr v-for="{ name, sample } in rows" :key="name">
            <th scope="row">{{ name }}</th><td>{{ sample.count }}</td>
            <td>{{ duration(sample.p50Ms) }}</td><td>{{ duration(sample.p90Ms) }}</td>
            <td>{{ duration(sample.p95Ms) }}</td><td>{{ duration(sample.maximumMs) }}</td>
            <td>{{ healthTime(sample.sampledAt) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="rows.length" class="field-hint">Если период не указан, показан последний час.
      В таблице задержки свыше часа входят только в догрузку. Часовая выборка ограничена последними 12 000 записями.
      Очередь и запись измеряются по пакетам. В P90 укладываются девять из десяти замеров.</p>
    <template v-if="thresholds.length">
      <strong>Каналы с задержкой комментариев</strong>
      <dl aria-label="Каналы с задержкой комментариев">
        <div v-for="[label, count] in thresholds" :key="label"><dt>{{ label }}</dt><dd>{{ count }}</dd></div>
      </dl>
      <p class="field-hint">Учитывается последний замер за час в каждом канале. Пороги пересекаются.</p>
    </template>
    <p v-if="report.performance?.commentWindowDays" class="field-hint">
      Сервер собирает комментарии в течение {{ report.performance.commentWindowDays }} суток с момента публикации поста.
      Правки не продлевают этот срок.
    </p>
    <template v-if="replyCounts.length && report.performance">
      <strong>Очередь повторных проверок</strong>
      <dl aria-label="Состояния повторных проверок">
        <template v-for="[label, count] in replyCounts" :key="label">
          <div v-if="count != null"><dt>{{ label }}</dt><dd>{{ count }}</dd></div>
        </template>
      </dl>
      <p v-if="report.performance.membershipMissingReplies != null" class="field-hint">
        Без доступа из-за неподтверждённого участия · {{ report.performance.membershipMissingReplies }}.
        <template v-if="report.performance.membershipMissingReplies">Обновите список «Вступила» у нужной сессии.</template>
      </p>
      <p v-if="rootSummary(report.performance)" class="field-hint">
        {{ rootSummary(report.performance) }} Учтены только проверки вне архива, отдельно для каждой сессии и чата.
      </p>
      <p class="field-hint">В просрочку попадают только активные повторы.
        <template v-if="report.performance.reviewWaitReplies">Разовая проверка возможна спустя 24 часа после последней попытки.</template>
        После выхода из чата доступные проверки возобновятся при подтверждённом возвращении этой сессии.
      </p>
    </template>
    <p v-if="report.performance?.overdueWithoutMembership" class="field-hint">
      Участие в группе проверяется по последнему снимку сессии. Без подтверждения участия может быть доступно гостевое чтение.
    </p>
    <dl v-if="report.performance">
      <div v-if="report.performance.unavailableMessages != null">
        <dt>В архиве недоступных сообщений</dt><dd>{{ report.performance.unavailableMessages }}</dd>
      </div>
      <div><dt>Просрочено проверок границ</dt><dd>{{ report.performance.overdueHolds }}</dd></div>
      <div><dt>Просрочено повторов</dt><dd>{{ report.performance.overdueReplies }}</dd></div>
      <div v-if="report.performance.overdueWithoutMembership != null">
        <dt>Из них без подтверждённого участия</dt><dd>{{ report.performance.overdueWithoutMembership }}</dd>
      </div>
      <div><dt>Ожидают пересмотра среди активных</dt><dd>{{ report.performance.reviews }}</dd></div>
      <div><dt>Максимальная просрочка</dt><dd>{{ duration(report.performance.oldestSeconds * 1000) }}</dd></div>
      <div v-if="report.performance.backlogDelta != null">
        <dt>Изменение просрочки за 5 мин, проверок</dt>
        <dd>{{ report.performance.backlogDelta > 0 ? '+' : '' }}{{ report.performance.backlogDelta }}</dd>
      </div>
      <div v-if="report.performance.recoverySeconds && (report.performance.backlogDelta ?? 0) < 0">
        <dt>До устранения просрочки</dt><dd>≈ {{ discussionLag(report.performance.recoverySeconds, false) }}</dd>
      </div>
    </dl>
    <p v-if="report.performance?.backlogDelta != null" class="field-hint">
      Изменение учитывает просроченные повторы и проверки границ. Прогноз возможен, пока очередь сокращается.
    </p>
  </section>
</template>

<style scoped>
.latency { display: grid; gap: 8px; overflow-x: auto; min-width: 0; }
.latency > * { min-width: 0; }
.latency strong:not(:first-child) { padding-top: 8px; border-top: 1px solid var(--line); }
.latency p, .latency dl, .latency dd { margin: 0; }
.latency dl { display: grid; gap: 6px 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); }
.latency dl > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline;
  gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line); }
.latency dt { color: var(--muted); overflow-wrap: anywhere; }
.latency dd { font-weight: 650; font-variant-numeric: tabular-nums; }
.latency-table { overflow-x: auto; }
table { width: 100%; font-variant-numeric: tabular-nums; margin-block: 8px; font-size: calc(.75rem * var(--text-scale)); }
td, th { text-align: right; padding: 4px; white-space: nowrap; }
th:first-child { min-width: 10em; text-align: left; white-space: normal; }
tbody th { font-weight: normal; }
</style>
