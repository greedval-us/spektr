import { computed, shallowRef } from 'vue';
import { captureModes } from '../../shared/config/capture.js';

export function useScenarioCatalog(scenarioId) {
  const catalog = shallowRef(null);
  const byId = computed(() => new Map(catalog.value?.scenarios.map(item => [item.id, item])));
  const selected = computed(() => byId.value.get(scenarioId.value));
  const missing = computed(() => scenarioId.value !== captureModes.keep && !!scenarioId.value && !selected.value);

  function stale(rows) {
    return catalog.value && rows?.some(row =>
      row.scenarioVersion && row.scenarioVersion !== byId.value.get(row.scenarioId)?.version);
  }

  function update(id, item) {
    const scenarios = catalog.value.scenarios.filter(row => row.id !== id);
    if (item) scenarios.push(item);
    catalog.value = { ...catalog.value, scenarios };
  }

  return { catalog, selected, missing, stale, update };
}
