import { computed, shallowRef, type Ref } from 'vue';
import type { CaptureApi, Membership, Scenario } from '../../api/types.ts';
import { captureModes } from '../../../shared/config/capture.js';

export function useScenarioCatalog(scenarioId: Ref<string>) {
  const catalog = shallowRef<Awaited<ReturnType<CaptureApi['listCaptureScenarios']>> | null>(null);
  const byId = computed(() => new Map(catalog.value?.scenarios.map(item => [item.id, item])));
  const selected = computed(() => byId.value.get(scenarioId.value));
  const missing = computed(() => scenarioId.value !== captureModes.keep && !!scenarioId.value && !selected.value);

  function stale(rows: Membership[] | null) {
    return catalog.value && rows?.some(row =>
      row.scenarioId && row.scenarioVersion && row.scenarioVersion !== byId.value.get(row.scenarioId)?.version);
  }

  function update(id: string, item?: Scenario) {
    if (!catalog.value) return;
    const scenarios = catalog.value.scenarios.filter(row => row.id !== id);
    if (item) scenarios.push(item);
    catalog.value = { ...catalog.value, scenarios };
  }

  return { catalog, selected, missing, stale, update };
}
