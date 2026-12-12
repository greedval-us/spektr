import { useCaptureApi } from '../../api/desktop.ts';
import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import type { Membership, Scenario } from '../../api/types.ts';
import { captureText as text } from '../../resources/capture.js';
import { useScenarioCatalog } from './useScenarioCatalog.ts';

type ScenarioFields = Pick<Scenario, 'name' | 'collectionId' | 'minPriority'>;

export function useCaptureScenarios(scenarioId: Ref<string>, initial: Readonly<Ref<{ scenarioId?: string }>>,
  chats?: Readonly<Ref<Membership[] | null>>, applying?: Readonly<Ref<boolean>>) {
  const api = useCaptureApi();
  const { catalog, selected, missing, stale, update } = useScenarioCatalog(scenarioId);
  const reviewedVersion = shallowRef<string>();
  const editing = shallowRef<{ item: Scenario | undefined } | null>(null);
  const confirming = shallowRef(false);
  const busy = shallowRef(false);
  const error = shallowRef('');
  const notice = shallowRef('');
  let active = true;
  onScopeDispose(() => { active = false; });

  // A catalog refresh can change the selected row without a new choice by the user.
  function acceptVersion() {
    reviewedVersion.value = selected.value?.version;
  }

  watch(scenarioId, () => {
    acceptVersion();
    confirming.value = false;
    notice.value = '';
  }, { flush: 'sync' });
  // The poll already reads selected chats. Reload the catalog only when their
  // scenario revision changes, keeping an open draft on its original revision.
  if (chats) watch(chats, rows => {
    if (applying?.value || busy.value || editing.value || confirming.value) return;
    if (stale(rows)) return reload();
  });

  async function run(action: () => Promise<void>) {
    if (busy.value || !active) return;
    error.value = notice.value = '';
    busy.value = true;
    try { await action(); }
    catch (cause) { if (active) error.value = cause instanceof Error ? cause.message : text.failure; }
    finally { busy.value = false; }
  }

  function edit(item?: Scenario) {
    editing.value = { item };
    error.value = notice.value = '';
  }

  function reload() {
    return run(async () => {
      const fresh = await api.listCaptureScenarios();
      if (!active) return;
      catalog.value = fresh;
      confirming.value = false;
      const current = editing.value?.item;
      if (current) {
        const item = fresh.scenarios.find(row => row.id === current.id);
        if (item) edit(item);
        else {
          editing.value = null;
          error.value = text.missing;
        }
      }
    });
  }

  function save(input: ScenarioFields) {
    return run(async () => {
      if (!editing.value) return;
      const { item } = editing.value;
      if (item && !item.version) throw new Error(text.outdated);
      const saved = await api.saveCaptureScenario(item ? { ...input, id: item.id, version: item.version } : input);
      if (!active) return;
      update(saved.id, saved);
      scenarioId.value = saved.id;
      acceptVersion();
      editing.value = null;
      notice.value = saved.id !== initial.value.scenarioId ? text.saved : text.updated;
    });
  }

  function remove() {
    return run(async () => {
      if (!selected.value) return;
      const { id, version } = selected.value;
      if (!version) throw new Error(text.outdated);
      await api.deleteCaptureScenario({ id, version });
      if (!active) return;
      update(id);
      if (scenarioId.value === id) scenarioId.value = initial.value.scenarioId ?? '';
      confirming.value = false;
      notice.value = text.removed;
    });
  }

  void reload();
  return { catalog, selected, missing, reviewedVersion, acceptVersion, editing, confirming, busy, error, notice,
    edit, reload, save, remove };
}
