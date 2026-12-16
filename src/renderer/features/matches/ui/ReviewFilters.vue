<script setup lang="ts">
import { shallowRef, ref } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import { useMatchesStore, type MatchFilters } from '../stores/matches.ts';
import { defaults, statuses } from '../review.ts';
import { useConnectionStore } from '../../../stores/connection.ts';
import { serverAddress } from '../../../../shared/serverAddress.js';
import { readPresets } from '../presets.ts';
import { useMatchExport } from '../useMatchExport.ts';

defineProps<{ count: number }>();
const emit = defineEmits<{ reset: []; apply: [filters: Partial<MatchFilters>] }>();
const store = useMatchesStore();
const api = useMatchesApi();
const access = useConnectionStore().access;
const key = 'spektr.filters.' + JSON.stringify(access && serverAddress(access));
const name = ref('');
const { busy, count: exported, error, download, cancel } = useMatchExport(api, () => store.filters);
const draft = ref({ ...defaults, ...store.filters.review });
const presets = shallowRef(readPresets(localStorage, key));

function apply() { emit('apply', { review: { ...draft.value } }); }
function save(remove = false) {
  const label = name.value.trim();
  if (!label) return;
  const rows = presets.value.filter(item => item.name !== label);
  if (!remove) rows.push({ name: label, filters: { ...store.filters, review: { ...draft.value } } });
  try {
    localStorage.setItem(key, JSON.stringify(rows));
    presets.value = rows;
    name.value = '';
  } catch { error.value = 'Не удалось сохранить фильтр на этом компьютере.'; }
}

</script>

<template>
  <details class="advanced">
    <summary>
      <svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
        <path d="M2 5h3m4 0h9M2 15h9m4 0h3"/><circle cx="7" cy="5" r="2"/><circle cx="13" cy="15" r="2"/>
      </svg>
      Фильтры и экспорт <strong v-if="count">{{ count }}</strong>
    </summary>
    <slot />
    <form @submit.prevent="apply">
      <label>Сессия<input v-model="draft.account" class="server-input" maxlength="120" /></label>
      <label>Название или ID чата<input v-model="draft.source" class="server-input" maxlength="120" /></label>
      <label>С даты, UTC<input v-model="draft.start" type="date" class="server-input" /></label>
      <label>По дату, UTC<input v-model="draft.end" type="date" class="server-input" /></label>
      <label>Статус<select v-model="draft.status" class="ui-select"><option value="">Все статусы</option>
        <option v-for="(label, id) in statuses" :key="id" :value="id">{{ label }}</option></select></label>
      <label>Метка<input v-model="draft.tag" class="server-input" maxlength="80" /></label>
      <label>Группировка<select v-model="draft.grouping" class="ui-select"><option value="">Все наблюдения</option>
        <option value="copies">Объединить дубли</option><option value="post">По публикации</option></select></label>
      <label><span><input v-model="draft.favorites" type="checkbox" /> Только избранное</span></label>
      <button class="ui-button action-button action-primary">Применить</button>
      <button type="button" class="ui-button action-button" @click="draft = { ...defaults }; emit('reset')">Сбросить</button>
    </form>
    <div class="tools">
      <input v-model="name" class="server-input" maxlength="60" aria-label="Название фильтра" placeholder="Название фильтра" />
      <button class="ui-button action-button" :disabled="!name.trim()" @click="save()">Сохранить на ПК</button>
      <span v-for="preset in presets" :key="preset.name">
        <button class="ui-button match-action" @click="draft = { ...defaults, ...preset.filters.review }; emit('apply', preset.filters)">{{ preset.name }}</button>
        <button class="ui-button match-action" :aria-label="'Удалить фильтр ' + preset.name" @click="name = preset.name; save(true)">×</button>
      </span>
    </div>
    <div class="tools">Экспорт выборки
      <button class="ui-button action-button" :disabled="busy" @click="download('xlsx')">Excel</button>
      <button class="ui-button action-button" :disabled="busy" @click="download('csv')">CSV</button>
      <span v-if="busy" role="status">Выгружено строк — {{ exported }}</span>
      <button v-if="busy" type="button" class="ui-button action-button" @click="cancel">Отменить</button>
    </div>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
  </details>
</template>

<style scoped>
details { font-size: var(--type-control); min-width: 0; }
details[open] { flex-basis: 100%; }
summary {
  cursor: pointer;
  color: var(--accent);
  display: flex;
  align-items: center;
  width: fit-content;
  padding: 6px 8px;
  gap: 6px;
  border-radius: var(--radius-control);
  font-weight: 550;
}
summary:hover, details[open] summary { background: var(--accent-soft); }
strong { color: var(--on-accent); background: var(--accent); padding: 0 6px; border-radius: 10px; }
details[open]::details-content {
  max-block-size: max(10rem, 45dvh);
  overflow: auto;
  padding: 0 6px 6px;
}
details[open] > form { animation: reveal var(--motion-page); }
form { border-top: 1px solid var(--line); padding-top: 8px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 8px; align-items: end; }
form, .tools { margin-top: 8px; }
@container telegram-panel (min-width: 42rem) {
  details .tools { display: inline-flex; margin-inline-end: 14px; max-width: 100%; }
  details .tools input { width: 10rem; }
}
label { display: grid; gap: 4px; }
input, label, select { min-width: 0; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.tools input { width: min(100%, 15rem); }
@container telegram-panel (max-width: 22rem) {
  details[open]::details-content { max-block-size: max(10rem, 40dvh); }
  .tools input { width: 100%; }
  form { grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); }
}
</style>
