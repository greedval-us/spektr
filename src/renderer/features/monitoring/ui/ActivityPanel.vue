<script setup lang="ts">
import { ref, shallowRef, onScopeDispose } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import type { ActivityPage, WorkspaceSettings } from '../../../api/types.ts';
import { createPagePolling } from '../../../shared/pagePolling.ts';
import { healthTime } from '../../../resources/sessionHealth.ts';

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
      <details name="monitor-activity">
        <summary>Уведомления · {{ page.alerts.length }}</summary>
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
      </details>
      <details name="monitor-activity">
        <summary>Журнал действий · {{ page.audit.length }}</summary>
        <p v-for="item in page.audit" :key="item.id">{{ healthTime(item.time) }} · {{ item.actor }} ·
          {{ actions[item.event] || item.event }} {{ item.subject }}</p>
      </details>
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
      <details name="monitor-activity">
        <summary>Резервная копия</summary>
        <p v-if="page.databaseSize">Размер базы · {{ page.databaseSize }}
          <span v-if="page.databaseFreePercent"> · Свободно на диске базы {{ page.databaseFreePercent }}%</span>
          <span v-if="page.backupFreePercent"> · На диске копий {{ page.backupFreePercent }}%</span>
        </p>
        <p>{{ page.backupOnline ? states[page.backupState] : 'Служба копирования не подключена' }}
          <span v-if="page.backupAt"> · Последняя копия {{ healthTime(page.backupAt) }}</span></p>
        <button class="ui-button action-button" :disabled="busy || !page.backupOnline || ['requested','running'].includes(page.backupState)"
          @click="submit(true)">Создать копию на сервере</button>
      </details>
    </template>
  </div>
</template>

<style scoped>
.activity { display: flex; flex-wrap: wrap; gap: 4px 14px; }
details[open], p { flex: 1 1 100%; overflow-wrap: anywhere; }
details[open] { max-height: min(24rem, 40dvh); overflow: auto; }
summary { cursor: pointer; color: var(--accent); padding: 5px 8px; border-radius: 7px; }
summary:hover, details[open] summary { background: var(--accent-soft); }
details[open] summary { position: sticky; top: 0; margin-bottom: 6px; }
form { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.server-input { width: min(100%, 10rem); }
</style>
