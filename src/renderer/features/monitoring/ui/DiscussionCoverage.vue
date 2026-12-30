<script setup lang="ts">
import type { discussionCoverage } from '../discussionCoverage.ts';
import { duration } from '../discussionLag.ts';

defineProps<{ data: NonNullable<ReturnType<typeof discussionCoverage>> }>();
</script>

<template>
  <details class="discussion-coverage">
    <summary>
      Проверка обсуждений
      <span v-if="data.unchecked300s != null" :class="{ overdue: data.unchecked300s }">Свыше 5 мин · {{ data.unchecked300s }} из {{ data.total }}</span>
      <span v-else :class="{ overdue: data.unchecked5m }">Без проверки от 5 мин · {{ data.unchecked5m }} из {{ data.total }}</span>
      <span v-if="data.atRisk != null" :class="{ overdue: data.atRisk }">&nbsp;Риск опоздания · {{ data.atRisk }}</span>
    </summary>
    <div class="coverage-body">
      <dl aria-label="Время без проверки обсуждения">
        <div v-for="[label, count] in data.ages" :key="label"><dt>{{ label }}</dt><dd>{{ count }}</dd></div>
        <div v-if="data.unchecked1800s != null"><dt>Свыше 30 мин</dt><dd>{{ data.unchecked1800s }}</dd></div>
      </dl>
      <p class="field-hint">
        Время с проверки свежих комментариев или с начала наблюдения. Пороги пересекаются. Каждый канал учитывается отдельно для каждой сессии.
        <template v-if="data.unchecked300s != null"> От 10 мин · {{ data.unchecked10m }}, от 15 мин · {{ data.unchecked15m }}.</template>
      </p>
      <template v-if="data.atRisk != null || data.oldestUncheckedSeconds != null || data.sweep || data.capacity != null">
        <dl aria-label="Прогноз проверки обсуждений">
          <div v-if="data.oldestUncheckedSeconds != null"><dt>Дольше всего без проверки</dt><dd>{{ data.oldestUncheckedSeconds }} с</dd></div>
          <div><dt>Обсуждений сейчас</dt><dd>{{ data.total }}</dd></div>
          <div><dt>Полный обход</dt><dd>{{ data.sweep ? '≈ ' + data.sweep : 'Нет оценки' }}</dd></div>
          <div><dt>Обсуждений за 5 минут</dt><dd>{{ data.capacity == null ? 'Нет оценки' : '≈ ' + data.capacity }}</dd></div>
        </dl>
        <p class="field-hint">Риск возникает через 240 с без проверки или при прогнозе опоздания. Время обхода и число обсуждений, доступных за 5 минут, зависят от текущего темпа и ограничений Telegram.</p>
      </template>
      <p v-if="data.causes" class="field-hint">Возможные причины задержки — {{ data.causes }}.</p>
      <p v-else-if="data.unchecked300s" class="field-hint">Причина превышения пяти минут неизвестна.</p>
      <dl aria-label="Обсуждения и задержка сбора">
        <div><dt>Без счётчика у поста</dt><dd>{{ data.withoutCounters }}</dd></div>
        <div><dt>Без уведомлений за час</dt><dd>{{ data.withoutNotifications }}</dd></div>
        <div><dt>Свежие · макс. за 5 мин</dt><dd>{{ data.fresh }}</dd></div>
        <div><dt>История · макс. отставание</dt><dd>{{ data.history }}</dd></div>
      </dl>
      <p v-if="data.eta">До догрузки истории с максимальным отставанием {{ data.eta }}</p>
      <template v-if="data.recent.length">
        <b>Запросы за последние 5 минут</b>
        <dl aria-label="Запросы за пять минут">
          <div v-for="[label, count] in data.recent" :key="label"><dt>{{ label }}</dt><dd>{{ count }}</dd></div>
        </dl>
      </template>
      <b>Запросы за последний час</b>
      <dl aria-label="Запросы и очереди за час">
        <div><dt>Проверки обсуждений</dt><dd>{{ data.checks }}</dd></div>
        <div><dt>Запросы проверок</dt><dd>{{ data.discussionRequests }}</dd></div>
        <div><dt>Запросов на проверку</dt><dd>{{ data.perCheck ?? 'Нет замера' }}</dd></div>
        <div><dt>Попадания в кеш</dt><dd>{{ data.cacheHits }}</dd></div>
        <div><dt>Все отправленные RPC</dt><dd>{{ data.requests }}</dd></div>
        <div><dt>Ожидали отправки</dt><dd>{{ data.queuedRequests }}</dd></div>
        <div><dt>Среднее ожидание</dt><dd>{{ data.wait }}</dd></div>
        <div><dt>Очередь занята</dt><dd>{{ data.busy }}</dd></div>
        <div v-if="data.averageResponseMs != null"><dt>Среднее время RPC после отправки</dt>
          <dd>{{ duration(Math.round(data.averageResponseMs)) }}</dd></div>
        <div v-if="data.averageCheckIntervalMs != null"><dt>Средний интервал проверок</dt>
          <dd>{{ duration(Math.round(data.averageCheckIntervalMs)) }}</dd></div>
        <div v-if="data.maximumCheckIntervalMs != null"><dt>Максимальный интервал проверок</dt>
          <dd>{{ duration(data.maximumCheckIntervalMs, 3) }}</dd></div>
      </dl>
      <p class="field-hint">
        Одинаковые запросы могут объединяться в один RPC. Очередь занята, пока хотя бы один запрос сессии ждёт отправки. Кеш и очередь учитывают все методы Telegram.
        <template v-if="data.averageCheckIntervalMs != null"> Интервал измеряется между успешными проверками одного обсуждения в одной сессии.</template>
        <template v-if="data.observed"> Самое короткое наблюдение за сессией — {{ data.observed }}.</template>
      </p>
    </div>
  </details>
</template>
