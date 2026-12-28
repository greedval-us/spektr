<script setup lang="ts">
import { computed, ref } from 'vue';
import ReplyDiagnostics from './ReplyDiagnostics.vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { readingLabel, healthTime, replyReasonLabel } from '../../../resources/sessionHealth.ts';
import type { Source } from '../useMonitoring.ts';
import {
  allowsReplySchedule, archiveCounts, boundaryInfo, collectionStatus, guestReader, rootSummary, scheduledReply,
} from '../collectionStatus.ts';
import { discussionLag, duration } from '../discussionLag.ts';

const props = defineProps<{ row: Source; busy: boolean }>();
const emit = defineEmits<{ command: [action: string] }>();
const visible = ref(false);
const commentSamples = computed(() => [
  ['Источник', props.row.commentLatency],
  ['Сессия ' + props.row.accountName, props.row.sessionCommentLatency],
] as const);
const modes: Record<string, string> = {
  all: 'Сообщения и комментарии', messages: 'Только сообщения', comments: 'Только комментарии', off: 'Не собирать',
};
const access = computed(() => {
  switch (props.row.accessStatus) {
    case 'archived': return 'Сессия вышла из чата';
    case 'detached': return 'Нет доступа к чату';
    case 'membership_missing': return 'Участие не подтверждено';
    case 'awaiting_approval': return 'Заявка ждёт одобрения';
    case 'joining': return 'Вступление в процессе';
    case 'failed': return 'Не удалось вступить';
    default:
      if (props.row.accessStatus) return 'Участие не подтверждено';
      return guestReader(props.row) ? 'Гостевое чтение' : '';
  }
});
const enabled = computed(() => !access.value && !props.row.paused && props.row.mode !== 'off');
const canSchedule = computed(() => allowsReplySchedule(props.row));
const nextReply = computed(() => scheduledReply(props.row, { retryAt: props.row.nextReplyAt }));
const waitingReviews = computed(() => canSchedule.value && !access.value ? props.row.reviewWaitReplies : 0);
const unavailable = computed(() => props.busy || ['offline', 'no_rules'].includes(props.row.state));
const reasons = computed(() => Object.entries(props.row.replyReasons ?? {}));
const archived = computed(() => props.row.accessStatus === 'archived');
const archives = computed(() => archiveCounts(props.row).filter(([, count]) => count > 0));
const archiveTotal = computed(() => archives.value.reduce((total, [, count]) => total + count, 0));
const roots = computed(() => props.row.dependentReplies ? rootSummary(props.row) : undefined);
const status = computed(() => collectionStatus(props.row.collectionState));
const historyBoundary = computed(() => archived.value ? undefined : boundaryInfo(props.row.historyBoundary));
// The diagnostic page is fetched once. Replace it when the source changes
// eligibility or enters/leaves recovery, without resetting it on each poll.
const diagnosticKey = computed(() => {
  const row = props.row;
  return [row.accountName, row.userId, row.chatId, row.accessStatus, guestReader(row), row.paused, row.mode === 'off',
    canSchedule.value, !!row.recovering, !!row.reviewWaitReplies, !!archiveTotal.value, !!row.exhausted].join('/');
});
const boundary = computed(() => boundaryInfo(props.row.discussion));
const warning = computed(() => ['boundary_unresolved', 'stalled', 'catching_up', 'review', 'throttled']
  .includes(props.row.collectionState ?? ''));
const lag = computed(() => {
  const sample = props.row.discussion;
  return sample && discussionLag(sample.lagSeconds, sample.behind);
});
function changeMode(event: Event) {
  const field = event.target as HTMLSelectElement;
  const action = field.value;
  field.value = props.row.mode;
  emit('command', action);
}
</script>

<template>
  <article class="monitor-row">
    <div class="source-name">
      <strong dir="auto" :title="row.title || row.chatId">{{ row.title || row.chatId }}</strong>
      <span :title="row.accountName + ' · ' + (access || row.scenario || 'Все правила')">{{ row.accountName }} · {{ access || row.scenario || 'Все правила' }}</span>
    </div>
    <div class="source-state">
      <strong :data-state="warning ? 'lagging' : row.collectionState || row.state">{{ status || readingLabel(row.state) || 'Нет данных' }}</strong>
      <span v-if="row.conflict && !archived">Конфликт коллекций</span>
      <span v-else-if="canSchedule && row.recovering">На восстановлении · {{ row.recovering }}</span>
      <span v-else-if="row.exhausted">Исчерпаны попытки · {{ row.exhausted }}</span>
      <span v-else-if="waitingReviews">Ждут разовой проверки · {{ waitingReviews }}</span>
      <span v-else-if="row.pending">В очереди · {{ row.pending }}</span>
      <span v-else-if="archiveTotal">В архиве · {{ archiveTotal }}</span>
      <span v-else-if="row.commentsState && !row.discussion">Комментарии · {{ readingLabel(row.commentsState) }}</span>
      <span v-if="row.historyLagSeconds" class="discussion-lag" data-state="lagging">
        История · {{ discussionLag(row.historyLagSeconds, true) }}
      </span>
      <span v-if="historyBoundary" class="discussion-lag" data-state="lagging" :title="historyBoundary.reason">
        История сообщений на паузе<template v-if="historyBoundary.time"> · Повтор с {{ historyBoundary.time }}</template>
      </span>
      <span v-if="boundary" class="discussion-lag" data-state="lagging">
        История обсуждения на паузе<template v-if="boundary.time"> · Повтор с {{ boundary.time }}</template>
      </span>
      <span v-else-if="row.discussion" class="discussion-lag" :data-state="row.discussion.behind ? 'lagging' : ''"
        :title="'Проверка истории обсуждения · ' + healthTime(row.discussion.checkedAt)">
        Комментарии · {{ row.discussion.behind ? (readingLabel(row.commentsState) || 'Отставание') + ' · ' : '' }}{{ lag }}
      </span>
      <span v-if="row.discussion?.freshLagSeconds != null" class="discussion-lag">
        Свежие комментарии · {{ discussionLag(row.discussion.freshLagSeconds, false) }}
      </span>
    </div>
    <div class="source-actions">
      <button v-if="enabled" class="ui-button tool-icon check-source" data-row-action="check" type="button" :disabled="unavailable"
        title="Проверить" :aria-label="'Проверить · ' + (row.title || row.chatId)" @click="emit('command', 'check')"><ActionIcon name="refresh" /></button>
      <button class="ui-button tool-icon source-options" data-row-action="primary" type="button" title="Сбор и диагностика" aria-haspopup="dialog"
        :aria-label="'Сбор и диагностика · ' + (row.title || row.chatId)" @click="visible = true"><ActionIcon name="adjust" /></button>
    </div>
    <DetailDialog v-if="visible" v-model="visible" :title="row.title || row.chatId">
      <div class="source-options-body">
        <span>{{ row.accountName }} · ID {{ row.chatId }} · {{ row.scenario || 'Все правила' }}</span>
        <strong v-if="row.conflict" class="settings-error">У канала и группы обсуждений разные коллекции. Комментарии исключены.</strong>
        <template v-if="access">
          <strong>{{ access }}</strong>
          <span v-if="archived">После очистки проверки сохранены в архиве. При повторном вступлении этой сессии сервер возобновит доступные проверки.</span>
          <span v-else-if="row.accessStatus === 'awaiting_approval'">Проверки приостановлены до вступления. Попытки не расходуются.</span>
          <span v-else-if="row.accessStatus === 'membership_missing'">Чат отсутствует в последнем списке групп. В разделе «Сессии Telegram» откройте «Группы и каналы» этой сессии и обновите список «Вступила». Обновление не отправляет заявку.</span>
          <span v-else-if="row.accessStatus === 'detached'">Проверки приостановлены до появления чата в списке групп этой сессии.</span>
          <span v-else>Доступна только история, которую Telegram разрешает читать без вступления.</span>
        </template>
        <label v-if="!access">Режим сбора
          <select class="ui-select" :value="row.mode" :disabled="busy" @change="changeMode">
            <option v-for="(label, id) in modes" :key="id" :value="id">{{ label }}</option>
          </select>
        </label>
        <label v-if="!access"><input type="checkbox" :checked="!row.ignoreEdits" :disabled="busy"
          @click.prevent="emit('command', row.ignoreEdits ? 'edits_on' : 'edits_off')" /> Проверять правки</label>
        <span v-if="row.paused">Действует пауза в настройках чата</span>
        <strong v-if="status && !archived">{{ status }}</strong>
        <span v-if="!archived">Сообщения · {{ readingLabel(row.state) || 'Нет данных' }}</span>
        <span v-if="row.commentsState">Комментарии · {{ readingLabel(row.commentsState) }}</span>
        <template v-if="row.discussion">
          <section v-if="boundary" class="boundary-info" aria-label="Граница мониторинга">
            <b>Не подтверждено начало истории обсуждения</b>
            <span>{{ boundary.reason }}</span>
            <span>Позиция сохранена. Свежие комментарии проверяются отдельно.</span>
            <span v-if="boundary.time">Повторный поиск с {{ boundary.time }}</span>
          </section>
          <strong v-else>Отставание истории обсуждения · {{ lag }}</strong>
          <span v-if="!boundary && row.discussion.cursorAt">История обработана до · {{ healthTime(row.discussion.cursorAt) }}</span>
          <span v-if="row.discussion.latestAt">Последнее известное сообщение · {{ healthTime(row.discussion.latestAt) }}</span>
          <span>Проверка истории · {{ healthTime(row.discussion.checkedAt) }}</span>
          <span v-if="row.discussion.recentCheckedAt">Проверка свежих сообщений · {{ healthTime(row.discussion.recentCheckedAt) }}</span>
          <span v-if="row.discussion.freshLagSeconds != null">Задержка последнего свежего комментария · {{ discussionLag(row.discussion.freshLagSeconds, false) }}</span>
          <span v-if="!boundary && row.discussion.recoveryRate">Сокращение отставания · {{ row.discussion.recoveryRate.toFixed(1) }} с за секунду</span>
          <span v-if="!boundary && row.discussion.etaSeconds">До завершения при текущей скорости · около {{ discussionLag(row.discussion.etaSeconds, false) }}</span>
          <span>Страниц истории с подключения · {{ row.discussion.pages }}</span>
          <span v-if="!boundary">Отставание считается по времени сообщений в группе обсуждения на момент проверки. Период тишины не учитывается.</span>
        </template>
        <template v-if="row.commentLatency || row.sessionCommentLatency">
          <strong>Задержка свежих комментариев за час</strong>
          <span v-for="[label, sample] in commentSamples" :key="label">
            {{ label }} · <template v-if="sample?.count">P50 {{ duration(sample.p50Ms) }} · P95 {{ duration(sample.p95Ms) }} · Замеров {{ sample.count }}</template>
            <template v-else>Пока нет замеров</template>
          </span>
        </template>
        <span v-if="row.historyCursor">История · ID {{ row.historyCursor }}</span>
        <span v-if="row.historyLagSeconds != null">Отставание сообщений · {{ discussionLag(row.historyLagSeconds, false) }}</span>
        <span v-if="row.checkedAt">Успешная проверка · {{ healthTime(row.checkedAt) }}</span>
        <template v-if="row.pending || row.exhausted || archiveTotal">
          <strong v-if="!archived">В очереди {{ row.pending }} · Исчерпаны попытки {{ row.exhausted }}</strong>
          <span v-if="waitingReviews">В том числе ждут разовой проверки · {{ waitingReviews }}. Она возможна спустя 24 часа после последней попытки. Вручную повторять не нужно.</span>
          <span v-if="roots">{{ roots }} Архив исключён.</span>
          <span v-for="[label, count] in archives" :key="label">{{ label }} · {{ count }}</span>
          <span v-if="row.protectedReplies || row.beforeJoinReplies">Для архивных записей ручной повтор недоступен.</span>
          <template v-if="reasons.length">
            <span v-if="canSchedule && row.dueReplies">Готовы к проверке · {{ row.dueReplies }}</span>
            <span v-if="canSchedule && row.recovering">На восстановлении · {{ row.recovering }}</span>
            <span v-if="nextReply">Ближайший срок повтора · {{ healthTime(row.nextReplyAt) }}</span>
            <dl class="reply-reasons">
              <div v-for="[reason, count] in reasons" :key="reason"><dt>{{ replyReasonLabel(reason) }}</dt><dd>{{ count }}</dd></div>
            </dl>
            <button v-if="enabled && canSchedule && row.exhausted && !row.recovering" type="button"
              class="ui-button action-button action-primary retry-source" :disabled="unavailable || row.state === 'waiting'"
              @click="emit('command', 'retry')">Повторить пропуски ({{ row.exhausted }})</button>
            <ReplyDiagnostics :key="diagnosticKey" :row="row" />
          </template>
          <span v-else>Для безопасного повтора обновите сервер.</span>
        </template>
        <slot />
      </div>
    </DetailDialog>
  </article>
</template>

<style scoped>
.monitor-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 10px;
  padding: 4px 6px; align-items: center; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
.monitor-row:hover { background: var(--row-hover); }
.source-name, .source-state, .source-options-body { min-width: 0; display: grid; gap: 0; user-select: text; }
.source-name > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.source-name strong { font-size: var(--type-label); }
.source-state strong { font-weight: 550; }
.source-state strong::before { content: ''; display: inline-block; vertical-align: .12em; width: .48em; height: .48em;
  margin-inline-end: 7px; background: currentColor; border-radius: 50%; }
.source-name span, .source-state span { font-size: .93em; }
.discussion-lag { grid-column: 1 / -1; font-variant-numeric: tabular-nums; }
.source-state :is([data-state=current], [data-state=live]) { color: var(--palette-teal); }
.source-state :is([data-state=error], [data-state=lagging], [data-state=stale]) { color: var(--palette-amber); }
span, dt { color: var(--muted); }
.source-actions { display: flex; gap: 4px; }
.source-options-body { gap: 6px; grid-template-columns: minmax(0, 1fr); }
.source-options-body label:has([type=checkbox]) { display: flex; gap: 6px; align-items: center; cursor: pointer; }
.boundary-info { display: grid; gap: 5px; padding: 9px 12px; border-left: 3px solid var(--palette-amber);
  background: var(--canvas); border-radius: 6px; font-variant-numeric: tabular-nums; }
.source-options-body strong { border-top: 1px solid var(--line); padding-top: 6px; }
.source-options-body select { display: block; margin-top: 3px; }
.reply-reasons { margin: 0; background: var(--canvas); border-radius: 9px; padding: 6px 9px; }
.reply-reasons div { display: flex; justify-content: space-between; gap: 10px; }
dd { margin: 0; font-weight: 600; }
.retry-source { justify-self: start; max-width: 100%; white-space: normal; height: auto; }
@container telegram-panel (width >= 48em) {
  .monitor-row { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) 64px; }
  .source-actions { justify-content: end; }
  .source-state, .source-name { grid-template-columns: minmax(0, 1fr) minmax(0, .9fr); gap: 8px; align-items: center; }
}
@container telegram-panel (max-width: 31em) {
  .monitor-row { grid-template-columns: minmax(0, 1fr) auto; gap: 2px 5px; }
  .source-state { display: flex; flex-wrap: wrap; align-items: center; gap: 0 7px; }
  .source-actions { grid-area: 1 / 2 / 3 / 3; flex-wrap: wrap; max-width: 72px; }
}
@container telegram-panel (max-width: 18em) {
  .monitor-row { padding-inline: 2px; }
  .source-actions { flex-direction: column; gap: 0; }
  .source-state { grid-column: 1 / -1; font-size: .92em; }
}
</style>
