<script setup lang="ts">
import { onScopeDispose, ref } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import { useMatchesStore, type MatchFilters } from '../stores/matches.ts';
import { defaults, statuses } from '../review.ts';
import { useConnectionStore } from '../../../stores/connection.ts';
import { serverAddress } from '../../../../shared/serverAddress.js';
import type { Observation } from '../../../api/types.ts';

const emit = defineEmits<{ apply: [filters: Partial<MatchFilters>] }>();
const store = useMatchesStore();
const api = useMatchesApi();
const access = useConnectionStore().access;
const key = 'spektr.filters.' + JSON.stringify(access && serverAddress(access));
const name = ref('');
const busy = ref(false);
const error = ref('');
const draft = ref({ ...defaults, ...store.filters.review });
const presets = ref<{ name: string; filters: MatchFilters }[]>([]);
let active = true;
onScopeDispose(() => { active = false; });
try { presets.value = JSON.parse(localStorage.getItem(key) || '[]'); } catch { presets.value = []; }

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

async function download(format: 'xlsx' | 'csv') {
  busy.value = true;
  error.value = '';
  const filters = { ...store.filters, review: { ...defaults, ...store.filters.review } };
  try {
    const items: Observation[] = [];
    let beforeId = '';
    let bytes = 0;
    do {
      const page = await api.listMatches({ ...filters, beforeId, limit: 100 });
      if (!active) return;
      if (page.nextBeforeId && page.nextBeforeId === beforeId) throw Error('Сервер повторил страницу.');
      beforeId = page.nextBeforeId;
      bytes += JSON.stringify(page.items).length;
      items.push(...page.items);
      if (items.length > 5000 || bytes > 16_000_000) throw Error('Сузьте фильтр. Лимит выгрузки — 5000 строк и 16 млн символов.');
    } while (beforeId);
    if (!items[0]?.review) throw Error('Для экспорта обновите сервер и проверьте фильтры.');
    const { exportFile } = await import('../exportMatches.ts');
    if (!active) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(exportFile(items, format));
    link.download = 'Spektr-' + new Date().toISOString().slice(0, 10) + '.' + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  } catch (cause) { error.value = (cause as Error).message; }
  finally { busy.value = false; }
}
</script>

<template>
  <details class="advanced">
    <summary>Фильтры и экспорт</summary>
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
      <button class="ui-button action-button">Применить</button>
      <button type="button" class="ui-button action-button" @click="draft = { ...defaults }; apply()">Сбросить</button>
    </form>
    <div class="tools">
      <input v-model="name" class="server-input" maxlength="60" aria-label="Название фильтра" placeholder="Название фильтра" />
      <button class="ui-button action-button" :disabled="!name.trim()" @click="save()">Сохранить на ПК</button>
      <span v-for="preset in presets" :key="preset.name">
        <button class="ui-button match-action" @click="draft = { ...defaults, ...preset.filters.review }; emit('apply', preset.filters)">{{ preset.name }}</button>
        <button class="ui-button match-action" :aria-label="'Удалить фильтр ' + preset.name" @click="name = preset.name; save(true)">×</button>
      </span>
    </div>
    <div class="tools">Выгрузить применённую выборку
      <button class="ui-button action-button" :disabled="busy" @click="download('xlsx')">Excel</button>
      <button class="ui-button action-button" :disabled="busy" @click="download('csv')">CSV</button>
    </div>
    <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
  </details>
</template>

<style scoped>
details { font-size: var(--type-control); min-width: 0; }
details[open] { flex-basis: 100%; }
summary { cursor: pointer; color: var(--accent); }
form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 10px; align-items: end; }
form, .tools { margin-top: 12px; }
label { display: grid; gap: 4px; }
input, label, select { min-width: 0; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.tools input { width: min(100%, 15rem); }
</style>
