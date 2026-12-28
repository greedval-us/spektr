<script setup lang="ts">
import { ref } from 'vue';
import { accessReason, accessStatus } from '../../../resources/groupAccess.ts';
import { healthTime } from '../../../resources/sessionHealth.ts';
import DetailDialog from '../../../shared/DetailDialog.vue';
import type { AccessAction, UnavailableGroup } from '../useUnavailableGroups.ts';

defineProps<{ row: UnavailableGroup; busy: boolean }>();
const emit = defineEmits<{ command: [action: AccessAction] }>();
const confirming = ref(false);
</script>

<template>
  <details class="access-row">
    <summary>
      <span>
        <strong dir="auto">{{ row.title || row.chatId }}</strong>
        <small>{{ row.accountName }} · ID {{ row.chatId }}</small>
      </span>
      <span>
        <b :class="{ recovered: row.status === 'recovered' }">{{ accessStatus(row.status) }}</b>
        <small>Проверка · {{ healthTime(row.lastCheckedAt) }}</small>
      </span>
    </summary>
    <div class="access-info">
      <span>{{ accessReason(row.reason) }} <code v-if="row.lastError">{{ row.lastError }}</code></span>
      <dl>
        <div v-if="row.username"><dt>Имя группы</dt><dd>@{{ row.username }}</dd></div>
        <div><dt>Исходная сессия</dt><dd>{{ row.accountName }}</dd></div>
        <div><dt>{{ row.canReassign ? 'Доступная замена' : 'Новая сессия' }}</dt><dd>{{ row.replacementAccount || '—' }}</dd></div>
        <div><dt>{{ row.status === 'awaiting_approval' ? 'Дата заявки' : 'Первая ошибка' }}</dt><dd>{{ healthTime(row.firstFailedAt) }}</dd></div>
        <div><dt>Ошибок</dt><dd>{{ row.failureCount }}</dd></div>
        <div v-if="row.nextCheckAt">
          <dt>{{ row.status === 'awaiting_approval' ? 'Следующая проверка заявки' : 'Ручная проверка не раньше' }}</dt>
          <dd>{{ healthTime(row.nextCheckAt) }}</dd>
        </div>
        <div><dt>Позиция истории</dt><dd>{{ row.historyCursor ? 'ID ' + row.historyCursor : '—' }}</dd></div>
        <div><dt>В очереди проверок</dt><dd>{{ row.pendingReplies }}</dd></div>
        <div><dt>Проверок в архиве</dt><dd>{{ row.archivedReplies }}</dd></div>
      </dl>
      <strong>История доступа</strong>
      <ol v-if="row.events.length">
        <li v-for="(event, index) in row.events" :key="index">
          <time :datetime="event.occurredAt">{{ healthTime(event.occurredAt) }}</time>
          <span>{{ accessStatus(event.status) }} · {{ accessReason(event.reason) }}</span>
        </li>
      </ol>
      <span v-else>Событий пока нет.</span>
      <div class="access-actions">
        <button v-if="row.canCheck" class="ui-button action-button" type="button" :disabled="busy"
          @click="emit('command', 'access_check')">Проверить доступ</button>
        <template v-if="row.canReassign && row.replacementAccount">
          <button class="ui-button action-button" type="button" aria-haspopup="dialog" :disabled="busy"
            @click="confirming = true">Переназначить</button>
          <DetailDialog v-if="confirming" v-model="confirming" title="Переназначить группу?" compact>
            <p>Назначить для «{{ row.title || row.chatId }}» сессию «{{ row.replacementAccount }}» вместо «{{ row.accountName }}»?</p>
            <p>Старая очередь проверок останется у исходной сессии.</p>
            <template #actions>
              <button class="ui-button action-button" type="button" @click="confirming = false">Отмена</button>
              <button class="ui-button action-button action-primary" type="button" :disabled="busy"
                @click="confirming = false; emit('command', 'reassign')">Переназначить</button>
            </template>
          </DetailDialog>
        </template>
        <span v-if="!row.canCheck && !(row.canReassign && row.replacementAccount)" class="field-hint">Ручные действия сейчас недоступны.</span>
      </div>
    </div>
  </details>
</template>
