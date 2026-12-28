<script setup lang="ts">
import { computed } from 'vue';
import { healthTime } from '../../../resources/sessionHealth.ts';
import type { Report } from '../useMonitoring.ts';

const props = defineProps<{ report: Report }>();
const rows = computed(() => {
  const { performance: p, writes: w } = props.report;
  const series = [
    ['Сообщения', p?.messages], ['Комментарии', p?.comments], ['Догрузка свыше часа', p?.history],
    ['Очередь сообщений', w?.captures?.waiting], ['Запись сообщений', w?.captures?.duration],
    ['Очередь повторов', w?.replies?.waiting], ['Запись повторов', w?.replies?.duration],
  ] as const;
  return series.flatMap(([name, sample]) => sample?.count ? [{ name, sample }] : []);
});
const replyCounts = computed(() => {
  const p = props.report.performance;
  if (p?.activeReplies == null) return [];
  return [
    ['Активные проверки', p.activeReplies],
    ['Ожидают одобрения заявки', p.awaitingApprovalReplies],
    ['Без доступа к чату', p.unavailableReplies],
    ['На паузе', p.pausedReplies],
    ['В архиве после выхода', p.archivedReplies],
    ['Попытки исчерпаны', p.exhaustedReplies],
  ] as const;
});
const duration = (ms: number) => ms < 1000 ? ms + ' мс' :
  (ms / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' с';
</script>

<template>
  <section v-if="report.performance || rows.length" class="latency" aria-label="Задержки сбора">
    <strong>Задержки за последний час</strong>
    <div v-if="rows.length" class="latency-table">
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
    <p class="field-hint">Задержка от публикации до обнаружения рассчитана по последним 12 000 сохранённых записям.
      Для P90 девять из десяти замеров укладываются в указанное время. Очередь и запись измеряются по пакетам.</p>
    <p v-if="report.performance?.commentWindowDays" class="field-hint">
      Сервер собирает комментарии в течение {{ report.performance.commentWindowDays }} суток с момента публикации поста.
      Правки не продлевают этот срок.
    </p>
    <template v-if="replyCounts.length">
      <strong>Очередь повторных проверок</strong>
      <dl aria-label="Состояния повторных проверок">
        <template v-for="[label, count] in replyCounts" :key="label">
          <div v-if="count != null"><dt>{{ label }}</dt><dd>{{ count }}</dd></div>
        </template>
      </dl>
      <p class="field-hint">В просрочку попадают только активные повторы. После выхода при очистке сессии записи остаются в архиве до подтверждённого возвращения.</p>
    </template>
    <p v-if="report.performance?.overdueWithoutMembership" class="field-hint">
      Участие в группе проверяется по последнему снимку сессии. Без подтверждения участия может быть доступно гостевое чтение.
    </p>
    <dl v-if="report.performance">
      <div><dt>Просрочено проверок границ</dt><dd>{{ report.performance.overdueHolds }}</dd></div>
      <div><dt>Просрочено повторов</dt><dd>{{ report.performance.overdueReplies }}</dd></div>
      <div v-if="report.performance.overdueWithoutMembership != null">
        <dt>Из них без подтверждённого участия</dt><dd>{{ report.performance.overdueWithoutMembership }}</dd>
      </div>
      <div><dt>Ожидают пересмотра</dt><dd>{{ report.performance.reviews }}</dd></div>
      <div><dt>Максимальная просрочка</dt><dd>{{ duration(report.performance.oldestSeconds * 1000) }}</dd></div>
    </dl>
  </section>
</template>

<style scoped>
.latency { display: grid; gap: 8px; overflow-x: auto; min-width: 0; }
.latency > * { min-width: 0; }
.latency strong:not(:first-child) { padding-top: 8px; border-top: 1px solid var(--line); }
.latency p, .latency dl, .latency dd { margin: 0; }
.latency dl { display: grid; gap: 6px 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); }
.latency dl > div { display: flex; align-items: baseline; justify-content: space-between;
  gap: 4px 10px; flex-wrap: wrap; padding: 6px 0; border-bottom: 1px solid var(--line); }
.latency dt { color: var(--muted); overflow-wrap: anywhere; }
.latency dd { font-weight: 650; font-variant-numeric: tabular-nums; }
.latency-table { overflow-x: auto; }
table { width: 100%; font-variant-numeric: tabular-nums; margin-block: 8px; font-size: 12px; }
td, th { text-align: right; padding: 4px; white-space: nowrap; }
th:first-child { text-align: left; white-space: normal; }
tbody th { font-weight: normal; }
</style>
