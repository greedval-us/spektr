<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import DirectorySelect from '../../../shared/DirectorySelect.vue';
import { ruleLimits } from '../../../../shared/config/ruleCatalog.js';
import { matchKinds } from '../../../../shared/config/telegram.js';
import { matchesText as text } from '../../../resources/matches.js';
import { rulesText } from '../../../resources/rules.js';
import { computed, shallowRef, ref } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import { useMatchesStore, type MatchFilters } from '../stores/matches.ts';
import { MatchFilterDraft } from '../MatchFilterDraft.ts';
import { statuses } from '../review.ts';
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
const collections = computed(() => store.collections.map(name => ({ id: name, name })));
const draft = ref(new MatchFilterDraft(store.filters));
const presets = shallowRef(readPresets(localStorage, key));
const { busy, count: exported, error, download, cancel } = useMatchExport(api, () => draft.value.snapshot());

function open() {
  draft.value = new MatchFilterDraft(store.filters);
  error.value = '';
  visible.value = true;
}
function priorityInput(event: Event) {
  const field = event.target as HTMLInputElement;
  draft.value.invalidPriority = !field.validity.valid;
  if (!draft.value.invalidPriority) draft.value.basic.minPriority = field.value === '' ? '' : String(field.valueAsNumber);
}
function apply(filters?: MatchFilters) {
  if (!filters && draft.value.invalid) return;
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
      <ActionIcon name="adjust" /> <strong v-if="count">{{ count }}</strong>
    </button>
    <DetailDialog v-model="visible" title="Фильтры и экспорт" wide>
      <form @submit.prevent="apply()">
        <label>{{ text.kind }}
          <select id="matches-kind" v-model="draft.basic.kind" class="ui-select">
            <option value="">{{ text.allKinds }}</option>
            <option v-for="kind in matchKinds" :key="kind" :value="kind">{{ text[kind] }}</option>
          </select>
        </label>
        <DirectorySelect id="matches-collection" v-model="draft.basic.collection" :label="rulesText.collection" :items="collections">
          <option value="">{{ rulesText.all }}</option>
        </DirectorySelect>
        <label>{{ text.minPriority }}
          <input id="matches-priority" class="server-input" type="number" :min="ruleLimits.minPriority" step="1"
            :max="ruleLimits.maxPriority" :placeholder="text.anyPriority" :value="draft.basic.minPriority"
            :aria-invalid="draft.invalidPriority" @input="priorityInput" />
        </label>
        <label>Сессия<input v-model="draft.review.account" class="server-input" maxlength="120" /></label>
        <label>Чат, @имя или ID<input v-model="draft.review.source" class="server-input" maxlength="120" /></label>
        <label>Отправлено с, UTC<input v-model="draft.review.start" type="date" class="server-input" /></label>
        <label>По дату включительно, UTC<input v-model="draft.review.end" type="date" class="server-input" /></label>
        <label>Статус<select v-model="draft.review.status" class="ui-select"><option value="">Все статусы</option>
          <option v-for="(label, id) in statuses" :key="id" :value="id">{{ label }}</option></select></label>
        <label>Метка<input v-model="draft.review.tag" class="server-input" maxlength="80" /></label>
        <label>Группировка<select v-model="draft.review.grouping" class="ui-select"><option value="">Все наблюдения</option>
          <option value="copies">Объединить дубли</option><option value="post">По публикации</option></select></label>
        <label><span><input v-model="draft.review.favorites" type="checkbox" /> Только избранное</span></label>
        <button class="ui-button action-button action-primary" :disabled="draft.invalid">Применить</button>
        <button type="button" class="ui-button action-button" @click="draft.reset(); apply()">Сбросить</button>
      </form>
      <p v-if="draft.invalidPriority" class="settings-error" role="alert">{{ text.priorityHint(ruleLimits.minPriority, ruleLimits.maxPriority) }}</p>
      <p v-if="draft.invalidDates" class="settings-error" role="alert">Начальная дата должна быть не позже конечной.</p>
      <div class="tools">
        <input v-model="name" class="server-input" maxlength="60" aria-label="Название фильтра" placeholder="Название фильтра" />
        <button class="ui-button action-button" :disabled="draft.invalid || !name.trim()" @click="save()">Сохранить на ПК</button>
        <span v-for="preset in presets" :key="preset.name">
          <button class="ui-button match-action" @click="apply(preset.filters)">{{ preset.name }}</button>
          <button class="ui-button match-action" :aria-label="'Удалить фильтр ' + preset.name" @click="name = preset.name; save(true)">×</button>
        </span>
      </div>
      <div class="tools">Экспорт выборки
        <button class="ui-button action-button" :disabled="busy || draft.invalid" @click="download('xlsx')">Excel</button>
        <button class="ui-button action-button" :disabled="busy || draft.invalid" @click="download('csv')">CSV</button>
        <span v-if="busy" role="status">Выгружено строк — {{ exported }}</span>
        <button v-if="busy" type="button" class="ui-button action-button" @click="cancel">Отменить</button>
      </div>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    </DetailDialog>
  </div>
</template>

<style scoped>
.filter-trigger { color: var(--accent); }
strong { color: var(--on-accent); background: var(--accent); padding: 0 6px; border-radius: 10px; }
form { border-top: 1px solid var(--line); padding-top: 8px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 8px; align-items: end; }
form, .tools { margin-top: 16px; }
.tools { border-top: 1px solid var(--line); padding-top: 14px; }
label { display: grid; gap: 4px; }
input, label, select { min-width: 0; }
.tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.tools input { width: min(100%, 15rem); }
@container telegram-panel (max-width: 22rem) {
  .tools input { width: 100%; }
  form { grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); }
}
</style>
