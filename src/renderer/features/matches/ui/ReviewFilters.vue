<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import CollectionFilter from './CollectionFilter.vue';
import { matchKinds } from '../../../../shared/config/telegram.js';
import { matchesText as text } from '../../../resources/matches.js';
import { shallowRef, ref, useId } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import { useMatchesStore, type MatchFilters } from '../stores/matches.ts';
import { MatchFilterDraft, periods } from '../MatchFilterDraft.ts';
import { useConnectionStore } from '../../../stores/connection.ts';
import { serverAddress } from '../../../../shared/serverAddress.js';
import { readPresets } from '../presets.ts';
import { useMatchExport } from '../useMatchExport.ts';

defineProps<{ count: number }>();
const emit = defineEmits<{ apply: [filters: Partial<MatchFilters>] }>();
const store = useMatchesStore();
const api = useMatchesApi();
const access = useConnectionStore().access;
const key = 'spektr.filters.' + JSON.stringify(access && serverAddress(access));
const formId = useId();
const visible = ref(false);
const name = ref('');
const draft = ref(new MatchFilterDraft(store.filters));
const presets = shallowRef(readPresets(localStorage, key));
const { busy, count: exported, error, download, cancel } = useMatchExport(api, () => draft.value.snapshot());

function open() {
  draft.value = new MatchFilterDraft(store.filters);
  error.value = '';
  visible.value = true;
}
defineExpose({ open });
function apply(filters?: MatchFilters) {
  if (!filters && draft.value.invalidDates) return;
  visible.value = false;
  emit('apply', filters ?? draft.value.snapshot());
}
function save(remove = false) {
  const label = name.value.trim();
  if (!label) return;
  const rows = presets.value.filter(item => item.name !== label);
  if (!remove) rows.push({ name: label, filters: draft.value.snapshot() });
  try {
    localStorage.setItem(key, JSON.stringify(rows));
    presets.value = rows;
    name.value = '';
  } catch { error.value = 'Не удалось сохранить фильтр на этом компьютере.'; }
}

</script>

<template>
  <div class="advanced">
    <button class="ui-button action-button filter-trigger" type="button" aria-haspopup="dialog"
      aria-label="Фильтры и экспорт" title="Фильтры и экспорт" @click="open">
      <ActionIcon name="adjust" /><span>Фильтры</span><strong v-if="count">{{ count }}</strong>
    </button>
    <DetailDialog v-model="visible" title="Фильтры и экспорт" wide>
      <form :id="formId" @submit.prevent="apply()">
        <CollectionFilter v-if="visible" v-model="draft.basic.collections" :items="store.collections" />
        <button v-if="draft.review.senderId" type="button" class="ui-button criterion" @click="draft.review.senderId = ''">
          Автор · {{ draft.review.senderId }} <ActionIcon name="close" />
        </button>
        <button v-if="draft.review.thread" type="button" class="ui-button criterion" @click="draft.review.thread = ''">
          Ветка обсуждения <ActionIcon name="close" />
        </button>
        <div class="criteria">
          <label>Сессия<input v-model="draft.review.account" class="server-input" maxlength="120" /></label>
          <label>Чат, @имя или ID<input v-model="draft.review.source" class="server-input" maxlength="120" /></label>
          <label>{{ text.kind }}
            <select id="matches-kind" :class="{ filtered: draft.basic.kind }" v-model="draft.basic.kind" class="ui-select">
              <option value="">{{ text.allKinds }}</option>
              <option v-for="kind in matchKinds" :key="kind" :value="kind">{{ text.kindFilters[kind] }}</option>
            </select>
          </label>
          <label>Метка<input v-model="draft.review.tag" class="server-input" maxlength="80" /></label>
          <label>Группировка<select v-model="draft.review.grouping" :class="{ filtered: draft.review.grouping }" class="ui-select"><option value="">Все наблюдения</option>
            <option value="copies">Объединить дубли</option><option value="post">По публикации</option></select></label>
          <label><span><input v-model="draft.review.favorites" type="checkbox" /> Только избранное</span></label>
        </div>
        <div class="period">
          <label>С даты (UTC)<input v-model="draft.review.start" type="date" class="server-input" /></label>
          <label title="По указанную дату включительно">По дату (UTC)<input v-model="draft.review.end" type="date" class="server-input" /></label>
          <div class="period-shortcuts" role="group" aria-label="Период по UTC, включая сегодня">
            <button v-for="period in periods" :key="period.days" type="button" class="ui-button" :data-days="period.days"
              :aria-pressed="draft.hasPeriod(period.days)" @click="draft.togglePeriod(period.days)">{{ period.label }}</button>
          </div>
        </div>
      </form>
      <p v-if="draft.invalidDates" class="settings-error" role="alert">Начальная дата должна быть не позже конечной.</p>
      <div class="filter-extras">
        <details>
          <summary>Сохранённые фильтры · {{ presets.length }}</summary>
          <div class="tools">
            <input v-model="name" class="server-input" maxlength="60" aria-label="Название фильтра" placeholder="Название фильтра"
              @keydown.enter.prevent="!draft.invalidDates && save()" />
            <button class="ui-button action-button" :disabled="draft.invalidDates || !name.trim()" @click="save()">Сохранить на ПК</button>
            <span v-for="preset in presets" :key="preset.name">
              <button class="ui-button match-action" :title="preset.name" @click="apply(preset.filters)">{{ preset.name }}</button>
              <button class="ui-button match-action" :aria-label="'Удалить фильтр ' + preset.name" @click="name = preset.name; save(true)">×</button>
            </span>
          </div>
        </details>
        <div class="tools">Экспорт
          <button class="ui-button action-button" :disabled="busy || draft.invalidDates" @click="download('xlsx')">Excel</button>
          <button class="ui-button action-button" :disabled="busy || draft.invalidDates" @click="download('csv')">CSV</button>
          <span v-if="busy" role="status">Выгружено строк — {{ exported }}</span>
          <button v-if="busy" type="button" class="ui-button action-button" @click="cancel">Отменить</button>
        </div>
      </div>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
      <template #actions>
        <button type="button" class="ui-button action-button" @click="draft.reset(); apply()">Сбросить</button>
        <button type="submit" :form="formId" class="ui-button action-button action-primary" :disabled="draft.invalidDates">Применить</button>
      </template>
    </DetailDialog>
  </div>
</template>

<style scoped>
.filter-trigger { gap: 6px; }
.filter-trigger:has(strong) { background-color: var(--accent-soft); color: var(--accent); border-color: var(--accent); }
@container telegram-panel (max-width: 55rem) {
  .filter-trigger span { display: none; }
}
strong { color: var(--on-accent); background: var(--accent); padding: 0 6px; border-radius: 10px; }
form, .tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
form { justify-content: flex-end; }
form > #matches-collection, .criteria { flex: 1 0 100%; min-width: 0; }
.criteria, .period { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px 10px; }
.period { flex: 1 0 100%; min-width: 0; align-items: end; }
.period-shortcuts { display: flex; align-items: center; gap: 2px; padding: 2px; border-radius: 9px; background: var(--segment); }
.period-shortcuts button { flex: auto; min-height: calc(var(--control-height) - 4px); padding: 2px 3px; white-space: nowrap; color: var(--muted); }
.period-shortcuts [aria-pressed=true] { background: var(--selected); color: var(--accent); box-shadow: var(--shadow-control); }
@container modal (width < 45em) {
  .criteria, .period { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .period-shortcuts { grid-column: 1 / -1; }
}
@media (height <= 680px) {
  .criteria, .period { row-gap: 4px; }
  form { gap: 6px; }
  .criteria label, .period label { gap: 2px; }
}
@container modal (width < 24em) {
  .criteria, .period { grid-template-columns: minmax(0, 1fr); }
}
label { display: grid; gap: 4px; align-self: end; }
input, label, select { min-width: 0; }
label span { display: flex; gap: 6px; align-items: center; min-height: var(--control-height); }
.filter-extras { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; border-top: 1px solid var(--line); margin-top: 8px; padding-top: 6px; }
.filter-extras details { flex: auto; min-width: 0; max-width: 100%; }
.filter-extras details[open] { flex-basis: 100%; }
.filter-extras summary { cursor: pointer; color: var(--accent); font-weight: 600; }
details .tools { margin-top: 8px; }
.tools span { display: flex; align-items: center; max-width: 100%; }
.tools span .match-action:first-child { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.tools span button:last-child { flex: none; min-width: 26px; }
.tools input { width: min(100%, 15rem); }
</style>
