<script setup lang="ts">
import ActionIcon from '../shared/ActionIcon.vue';
import DetailDialog from '../shared/DetailDialog.vue';
import { computed, ref, watch } from 'vue';
import { useRulesApi } from '../api/desktop.ts';
import { useConnectionStore } from '../stores/connection.ts';
import { usePreferencesStore } from '../stores/preferences.ts';

const api = useRulesApi();
const preferences = usePreferencesStore();
const connection = useConnectionStore();
const alerts = computed(() => preferences.settings?.priorityAlerts ?? {});
const channels = { sound: 'Звук', system: 'Системное уведомление' } as const;
type Channel = keyof typeof channels;

function toggle(priority: number, channel: Channel) {
  const next = { ...alerts.value };
  const current = next[priority];
  if (current === channel) delete next[priority];
  else if (current === 'both') next[priority] = channel === 'sound' ? 'system' : 'sound';
  else next[priority] = current ? 'both' : channel;
  void preferences.setPreference('priorityAlerts', next);
}

const colors = computed(() => preferences.settings?.priorityColors ?? {});
const priorities = ref<number[]>([]);
const loading = ref(false);
const error = ref('');
const expanded = ref(false);
let revision = 0;

async function load() {
  const request = ++revision;
  loading.value = true;
  error.value = '';
  const values = new Set<number>();
  try {
    let offset = 0;
    for (;;) {
      const page = await api.listPriorities({ offset });
      if (request !== revision) return;
      for (const priority of page.priorities) values.add(priority);
      if (!page.more) break;
      if (!page.priorities.length) throw Error('Сервер вернул пустую страницу приоритетов.');
      offset += page.priorities.length;
    }
    priorities.value = [...values];
  } catch (cause) {
    if (request === revision) error.value = (cause as Error).message;
  } finally {
    if (request === revision) loading.value = false;
  }
}

watch([expanded, () => connection.access], ([open, access], _, onCleanup) => {
  priorities.value = [];
  if (open && access?.configured) void load();
  onCleanup(() => { ++revision; });
});

function setColor(priority: number, value?: string) {
  const next = { ...colors.value };
  if (value) next[priority] = value;
  else delete next[priority];
  void preferences.setPreference('priorityColors', next);
}
</script>

<template>
  <button class="ui-button surface-panel priority-preferences" aria-haspopup="dialog" type="button" @click="expanded = true">
    <ActionIcon name="bell" /> <span>Цвета приоритетов и уведомления</span> <span class="disclosure-chevron" aria-hidden="true"></span>
  </button>
  <DetailDialog v-if="expanded" v-model="expanded" title="Цвета приоритетов и уведомления" wide>
    <details>
      <summary>Как работают приоритеты</summary>
      <p class="field-hint">Цвет строки и оповещения зависят от высшего приоритета. Цвета хранятся на этом ПК.</p>
      <p class="field-hint">Оповещения работают в фоне. Фильтры и часы показа — в «Мониторинге».</p>
    </details>
    <p v-if="!connection.access?.configured" class="field-hint">Подключитесь к серверу, чтобы загрузить приоритеты слов и ID.</p>
    <template v-else>
      <button class="ui-button action-button" type="button" :disabled="loading" @click="load">
        {{ loading ? 'Загрузка…' : 'Обновить список' }}
      </button>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
      <p v-else-if="!loading && !priorities.length" class="field-hint">В списке слов и ID пока нет правил.</p>
      <div class="priorities">
        <div v-for="priority in priorities" :key="priority" class="priority">
          <label>Приоритет {{ priority }}
            <input type="color" :value="colors[priority] ?? '#808080'"
              @change="setColor(priority, ($event.target as HTMLInputElement).value)" />
          </label>
          <button class="ui-button match-action" type="button" :disabled="!colors[priority]"
            :aria-label="'Сбросить цвет приоритета ' + priority" @click="setColor(priority)">
            {{ colors[priority] ? 'Сбросить' : 'Без цвета' }}
          </button>
          <div class="channels">
            <label v-for="(title, channel) in channels" :key="channel">
              <input type="checkbox" :aria-label="title + ' · Приоритет ' + priority"
                :checked="alerts[priority] === 'both' || alerts[priority] === channel" @change="toggle(priority, channel)" />
              {{ title }}
            </label>
          </div>
        </div>
      </div>
    </template>
  </DetailDialog>
</template>

<style scoped>
details { margin-bottom: 6px; }
summary { cursor: pointer; color: var(--accent); }
.priority-preferences { grid-column: 1 / -1; padding: 16px; min-width: 0; overflow-wrap: anywhere; text-align: start; gap: 10px; justify-content: start; font-weight: 600; }
@container settings (max-width: 20rem) { .priority-preferences svg { display: none; } }
.disclosure-chevron { margin-inline-start: auto; }
input { cursor: pointer; }
input[type=color] { width: 34px; height: 28px; border: 1px solid var(--line); border-radius: 7px; background: var(--field); padding: 2px; }
input::-webkit-color-swatch-wrapper { padding: 0; }
input::-webkit-color-swatch { border: none; border-radius: 4px; }
.priorities { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap: 4px 16px; margin-top: 8px; }
.priority, label { display: flex; align-items: center; gap: 8px; }
.priority { flex-wrap: wrap; padding-block: 5px; border-top: 1px solid var(--line); }
.priority > label { flex: 1 0 auto; max-width: 100%; justify-content: space-between; }
.channels { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: var(--type-control); }
</style>
