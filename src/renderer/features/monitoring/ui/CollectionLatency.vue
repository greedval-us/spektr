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
const duration = (ms: number) => ms < 1000 ? ms + ' мс' :
  (ms / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' с';
</script>

<template>
  <section v-if="report.performance || rows.length" class="latency" aria-label="Задержки сбора">
    <strong>Задержки за последний час</strong>
    <table v-if="rows.length">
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
    <p class="field-hint">Задержка от публикации до обнаружения рассчитана по последним 12 000 сохранённых записям.
      Для P90 девять из десяти замеров укладываются в указанное время. Очередь и запись измеряются по пакетам.</p>
    <p v-if="report.performance?.commentWindowDays" class="field-hint">
      Сервер собирает комментарии в течение {{ report.performance.commentWindowDays }} суток с момента публикации поста.
      Правки не продлевают этот срок.
    </p>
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
.latency { overflow-x: auto; min-width: 0; }
table { width: 100%; font-variant-numeric: tabular-nums; margin-block: 8px; font-size: 12px; }
td, th { text-align: right; padding: 4px; white-space: nowrap; }
th:first-child { text-align: left; white-space: normal; }
tbody th { font-weight: normal; }
</style>
