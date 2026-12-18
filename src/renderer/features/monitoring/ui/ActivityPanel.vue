<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { ref, shallowRef, onScopeDispose } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import type { ActivityPage, WorkspaceSettings } from '../../../api/types.ts';
import { createPagePolling } from '../../../shared/pagePolling.ts';
import { healthTime } from '../../../resources/sessionHealth.ts';

const visible = ref({ alerts: false, audit: false, backup: false });
const api = useMatchesApi();
const page = shallowRef<ActivityPage>();
const draft = ref<WorkspaceSettings>();
const error = ref('');
const busy = ref(false);
const note = ref('');
const states: Record<string,string> = { idle: 'Готова к запуску', running: 'Выполняется', requested: 'В очереди',
  ready: 'Копия создана', failed: 'Ошибка копирования' };
const actions: Record<string,string> = {
  SaveReview: 'Изменена обработка', SetPreferences: 'Настроены уведомления', RequestBackup: 'Запрошена копия',
  SaveRule: 'Сохранено правило', ReplaceRule: 'Изменено правило', DeleteRule: 'Удалено правило',
  ImportRules: 'Импорт правил', ControlSource: 'Управление источником', SetChatCapture: 'Настройки сбора',
  SaveCaptureScenario: 'Сохранён сценарий', DeleteCaptureScenario: 'Удалён сценарий', ConnectSession: 'Подключение сессии',
  SaveCollection: 'Сохранена коллекция', DeleteCollection: 'Удалена коллекция', CleanSession: 'Очистка сессии',
};
async function read() {
  page.value = await api.getActivity();
  error.value = '';
}
const poll = createPagePolling(read, cause => { error.value = cause.message; }, 30_000);
onScopeDispose(poll.stop);
void poll.refresh();
async function submit(backup = false) {
  busy.value = true;
  note.value = '';
  try {
    if (backup) await api.requestBackup();
    else if (draft.value) {
      await api.setPreferences({ ...draft.value });
      draft.value = undefined;
    }
    note.value = backup ? 'Запрос отправлен службе копирования.' : 'Настройки сохранены.';
    await poll.refresh();
  } catch (cause) { error.value = (cause as Error).message; }
  finally { busy.value = false; }
}
</script>

<template>
  <div class="activity">
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    <p v-if="note" role="status">{{ note }}</p>
    <template v-if="page">
      <button class="ui-button activity-trigger" type="button" aria-haspopup="dialog" @click="visible.alerts = true">
        <ActionIcon name="bell" /> Уведомления · {{ page.alerts.length }}
      </button>
      <DetailDialog v-if="visible.alerts" v-model="visible.alerts" title="Уведомления">
        <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
        <p v-if="note" role="status">{{ note }}</p>
        <button v-if="page.settings && !draft" class="ui-button action-button" @click="draft = { ...page.settings }">Настроить</button>
        <form v-if="draft" @submit.prevent="submit()">
          <label><input v-model="draft.alerts" type="checkbox" /> Совпадения</label>
          <label><input v-model="draft.commentsOnly" type="checkbox" /> Только комментарии</label>
          <label><input v-model="draft.errors" type="checkbox" /> Ошибки сервера</label>
          <label>Приоритет от <input v-model.number="draft.priority" class="server-input" type="number" required min="0" max="2147483647" /></label>
          <label>ID автора <input v-model.trim="draft.senderId" class="server-input" pattern="[1-9][0-9]{0,18}" /></label>
          <label>Показывать с <input v-model.number="draft.startHour" type="number" class="server-input" required min="0" max="23" /></label>
          <label>До <input v-model.number="draft.endHour" type="number" class="server-input" required min="0" max="23" /></label>
          <span>Часы компьютера. Одинаковые значения включают показ круглосуточно.</span>
          <button class="ui-button action-button" :disabled="busy">Сохранить</button>
          <button class="ui-button action-button" type="button" @click="draft = undefined">Отмена</button>
        </form>
        <p v-if="!page.alerts.length">Нет уведомлений.</p>
        <p v-for="item in page.alerts" :key="item.id">{{ healthTime(item.time) }} ·
          {{ item.event === 'match' ? 'Совпадение №' + item.captureId : item.event }} · {{ item.subject }}</p>
      </DetailDialog>
      <button class="ui-button activity-trigger" type="button" aria-haspopup="dialog" @click="visible.audit = true">
        <ActionIcon name="journal" /> Журнал действий · {{ page.audit.length }}
      </button>
      <DetailDialog v-if="visible.audit" v-model="visible.audit" title="Журнал действий">
        <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
        <p v-if="note" role="status">{{ note }}</p>
        <p v-if="!page.audit.length">Журнал пока пуст.</p>
        <p v-for="item in page.audit" :key="item.id">{{ healthTime(item.time) }} · {{ item.actor }} ·
          {{ actions[item.event] || item.event }} {{ item.subject }}</p>
      </DetailDialog>
      <p v-if="page.backupOverdue" role="alert" class="settings-error">Последняя копия старше 25 часов.</p>
      <p v-if="page.backupState === 'failed'" role="alert" class="settings-error">
        Ошибка копирования. Проверьте свободное место и права записи.
        <span v-if="page.backupOnline && page.backupRetryAt">Повтор {{ healthTime(page.backupRetryAt) }}</span>
      </p>
      <p v-if="page.databaseFreePercent && Number(page.databaseFreePercent) <= 10" role="alert" class="settings-error">
        На диске PostgreSQL осталось {{ page.databaseFreePercent }}% места.
      </p>
      <p v-if="page.backupFreePercent && Number(page.backupFreePercent) <= 10" role="alert" class="settings-error">
        На диске резервных копий осталось {{ page.backupFreePercent }}% места.
      </p>
      <button class="ui-button activity-trigger" type="button" aria-haspopup="dialog" @click="visible.backup = true">
        <ActionIcon name="backup" /> Резервная копия
      </button>
      <DetailDialog v-if="visible.backup" v-model="visible.backup" title="Резервная копия">
        <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
        <p v-if="note" role="status">{{ note }}</p>
        <p v-if="page.databaseSize">Размер базы · {{ page.databaseSize }}
          <span v-if="page.databaseFreePercent"> · Свободно на диске базы {{ page.databaseFreePercent }}%</span>
          <span v-if="page.backupFreePercent"> · На диске копий {{ page.backupFreePercent }}%</span>
        </p>
        <p>{{ page.backupOnline ? states[page.backupState] : 'Служба копирования не подключена' }}
          <span v-if="page.backupAt"> · Последняя копия {{ healthTime(page.backupAt) }}</span></p>
        <button class="ui-button action-button" :disabled="busy || !page.backupOnline || ['requested','running'].includes(page.backupState)"
          @click="submit(true)">Создать копию на сервере</button>
      </DetailDialog>
    </template>
  </div>
</template>

<style scoped>
.activity { display: flex; flex-wrap: wrap; gap: 4px 14px; }
p { flex: 1 1 100%; overflow-wrap: anywhere; margin: 0; padding-block: 8px; }
p + p { border-top: 1px solid var(--line); }
.activity-trigger { gap: 7px; padding: 6px 8px; min-height: 34px; color: var(--muted); }
.activity-trigger:hover { color: var(--accent); }
form label:has(.server-input) { display: grid; gap: 4px; }
form { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.server-input { width: min(100%, 10rem); }
</style>
