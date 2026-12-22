<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import CollectionFilter from './CollectionFilter.vue';
import { matchKinds } from '../../../../shared/config/telegram.js';
import { matchesText as text } from '../../../resources/matches.js';
import { shallowRef, ref } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import { useMatchesStore, type MatchFilters } from '../stores/matches.ts';
import { MatchFilterDraft } from '../MatchFilterDraft.ts';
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
      <form @submit.prevent="apply()">
        <CollectionFilter v-model="draft.basic.collections" :items="store.collections" />
        <div class="criteria">
          <label>Сессия<input v-model="draft.review.account" class="server-input" maxlength="120" /></label>
          <label>Чат, @имя или ID<input v-model="draft.review.source" class="server-input" maxlength="120" /></label>
          <label>{{ text.kind }}
            <select id="matches-kind" v-model="draft.basic.kind" class="ui-select">
              <option value="">{{ text.allKinds }}</option>
              <option v-for="kind in matchKinds" :key="kind" :value="kind">{{ text[kind] }}</option>
            </select>
          </label>
          <label>Метка<input v-model="draft.review.tag" class="server-input" maxlength="80" /></label>
          <label>Группировка<select v-model="draft.review.grouping" class="ui-select"><option value="">Все наблюдения</option>
            <option value="copies">Объединить дубли</option><option value="post">По публикации</option></select></label>
          <label><span><input v-model="draft.review.favorites" type="checkbox" /> Только избранное</span></label>
          <label>Отправлено с, UTC<input v-model="draft.review.start" type="date" class="server-input" /></label>
          <label>По дату включительно, UTC<input v-model="draft.review.end" type="date" class="server-input" /></label>
        </div>
        <button class="ui-button action-button action-primary" :disabled="draft.invalidDates">Применить</button>
        <button type="button" class="ui-button action-button" @click="draft.reset(); apply()">Сбросить</button>
      </form>
      <p v-if="draft.invalidDates" class="settings-error" role="alert">Начальная дата должна быть не позже конечной.</p>
      <details>
        <summary>Сохранённые фильтры · {{ presets.length }}</summary>
        <div class="tools">
          <input v-model="name" class="server-input" maxlength="60" aria-label="Название фильтра" placeholder="Название фильтра" />
          <button class="ui-button action-button" :disabled="draft.invalidDates || !name.trim()" @click="save()">Сохранить на ПК</button>
          <span v-for="preset in presets" :key="preset.name">
            <button class="ui-button match-action" @click="apply(preset.filters)">{{ preset.name }}</button>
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
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    </DetailDialog>
  </div>
</template>

<style scoped>
.filter-trigger { gap: 6px; }
@container telegram-panel (max-width: 55rem) {
  .filter-trigger span { display: none; }
}
strong { color: var(--on-accent); background: var(--accent); padding: 0 6px; border-radius: 10px; }
form, .tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
form { justify-content: flex-end; }
form > fieldset, .criteria { flex: 1 0 100%; min-width: 0; }
.criteria { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 18px; margin-block: 6px 12px; }
label { display: grid; gap: 4px; align-self: end; }
input, label, select { min-width: 0; }
label span { display: flex; gap: 6px; align-items: center; min-height: 34px; }
details { border-block: 1px solid var(--line); margin-top: 16px; padding-block: 12px; }
summary { cursor: pointer; color: var(--accent); font-weight: 600; }
.tools { margin-top: 12px; }
.tools input { width: min(100%, 15rem); }
@media (max-width: 540px) {
  .criteria { grid-template-columns: minmax(0, 1fr); }
}
</style>
