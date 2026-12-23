<script setup lang="ts">
import ExpandableText from '../../../shared/ExpandableText.vue';
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { ref, shallowRef, onScopeDispose, useId } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import type { ActivityPage, WorkspaceSettings } from '../../../api/types.ts';
import { createPagePolling } from '../../../shared/pagePolling.ts';
import { healthTime } from '../../../resources/sessionHealth.ts';

const formId = useId();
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
  if (busy.value) return;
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
      <button class="ui-button activity-trigger" type="button" aria-haspopup="dialog" title="Уведомления" @click="visible.alerts = true">
        <ActionIcon name="bell" /><span>Уведомления</span> {{ page.alerts.length }}
      </button>
      <DetailDialog v-if="visible.alerts" v-model="visible.alerts" title="Уведомления">
        <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
        <p v-if="note" role="status">{{ note }}</p>
        <button v-if="page.settings && !draft" class="ui-button action-button" @click="draft = { ...page.settings }">Настроить</button>
        <form v-if="draft" :id="formId" @submit.prevent="submit()">
          <fieldset class="field-group alert-options" :disabled="busy">
            <label><input v-model="draft.alerts" type="checkbox" /> Совпадения</label>
            <label><input v-model="draft.commentsOnly" type="checkbox" /> Только комментарии</label>
            <label><input v-model="draft.errors" type="checkbox" /> Ошибки сервера</label>
          </fieldset>
          <fieldset class="field-group alert-fields" :disabled="busy">
            <label>Приоритет от <input v-model.number="draft.priority" class="server-input" type="number" required min="0" max="2147483647" /></label>
            <label>ID автора <input v-model.trim="draft.senderId" class="server-input" pattern="[1-9][0-9]{0,18}" /></label>
            <label>С часа <input v-model.number="draft.startHour" type="number" class="server-input" required min="0" max="23" /></label>
            <label>До часа <input v-model.number="draft.endHour" type="number" class="server-input" required min="0" max="23" /></label>
          </fieldset>
          <span class="field-hint">Местное время. Одинаковые часы — круглосуточно.</span>
        </form>
        <template v-if="draft" #actions>
          <button class="ui-button action-button" type="button" :disabled="busy" @click="draft = undefined">Отмена</button>
          <button class="ui-button action-button action-primary" type="submit" :form="formId" :disabled="busy">
            {{ busy ? 'Сохранение…' : 'Сохранить' }}
          </button>
        </template>
        <p v-if="!page.alerts.length">Нет уведомлений.</p>
        <ul v-else class="events">
          <li v-for="item in page.alerts" :key="item.id">
            <time :datetime="item.time">{{ healthTime(item.time) }}</time>
            <ExpandableText :text="(item.event === 'match' ? 'Совпадение №' + item.captureId : item.event) + ' · ' + item.subject" />
          </li>
        </ul>
      </DetailDialog>
      <button class="ui-button activity-trigger" type="button" aria-haspopup="dialog" title="Журнал действий" @click="visible.audit = true">
        <ActionIcon name="journal" /><span>Журнал действий</span> {{ page.audit.length }}
      </button>
      <DetailDialog v-if="visible.audit" v-model="visible.audit" title="Журнал действий">
        <p v-if="error" role="alert" class="settings-error">{{ error }}</p>
        <p v-if="note" role="status">{{ note }}</p>
        <p v-if="!page.audit.length">Журнал пока пуст.</p>
        <ul v-else class="events">
          <li v-for="item in page.audit" :key="item.id">
            <time :datetime="item.time">{{ healthTime(item.time) }}</time>
            <ExpandableText :text="item.actor + ' · ' + (actions[item.event] || item.event) + ' ' + item.subject" />
          </li>
        </ul>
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
      <button class="ui-button activity-trigger" type="button" aria-haspopup="dialog" title="Резервная копия" @click="visible.backup = true">
        <ActionIcon name="backup" /><span>Резервная копия</span>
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
.activity { display: flex; flex-wrap: wrap; gap: 4px 8px; }
p { flex: 1 1 100%; overflow-wrap: anywhere; margin: 0; padding-block: 8px; }
p + p { border-top: 1px solid var(--line); }
.activity .events { list-style: none; padding: 0; }
.events li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 10px; padding: 5px 2px; }
.events li + li { border-top: 1px solid var(--line); }
.events time { color: var(--muted); font-variant-numeric: tabular-nums; }
@container modal (width < 30em) {
  .events li { grid-template-columns: minmax(0, 1fr); }
}
.activity-trigger { gap: 7px; padding: 4px 6px; min-height: var(--control-height); color: var(--muted); }
.activity-trigger:hover { color: var(--accent); }
@container telegram-panel (max-width: 32em) {
  .activity-trigger span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.alert-options { display: flex; gap: 4px 14px; flex-wrap: wrap; }
.alert-options label { display: flex; gap: 6px; align-items: center; cursor: pointer; min-height: var(--control-height); }
.alert-fields { display: grid; grid-template-columns: 1.2fr 1.6fr .8fr .8fr; align-items: end; gap: 6px 10px; }
.alert-fields label { display: grid; gap: 3px; }
@container modal (max-width: 34em) {
  .alert-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
