import { useCaptureApi } from '../api/desktop.ts';
import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { captureText as text } from '../resources/capture.js';
import { useScenarioCatalog } from './useScenarioCatalog.js';

export function useCaptureScenarios(scenarioId, initial, chats, applying) {
  const api = useCaptureApi();
  const { catalog, selected, missing, stale, update } = useScenarioCatalog(scenarioId);
  const editing = shallowRef(null);
  const confirming = ref(false);
  const busy = ref(false);
  const error = ref('');
  const notice = ref('');
  let active = true;
  onScopeDispose(() => { active = false; });

  watch(scenarioId, () => { confirming.value = false; notice.value = ''; }, { flush: 'sync' });
  // The poll already reads selected chats. Reload the catalog only when their
  // scenario revision changes, keeping an open draft on its original revision.
  if (chats) watch(chats, rows => {
    if (applying?.value || busy.value || editing.value || confirming.value) return;
    if (stale(rows)) reload();
  });

  async function run(action) {
    if (busy.value || !active) return;
    error.value = notice.value = '';
    busy.value = true;
    try { await action(); }
    catch (cause) { if (active) error.value = cause.message || text.failure; }
    finally { busy.value = false; }
  }

  function edit(item) {
    editing.value = { item };
    error.value = notice.value = '';
  }

  function reload() {
    return run(async () => {
      const fresh = await api.listCaptureScenarios();
      if (!active) return;
      catalog.value = fresh;
      confirming.value = false;
      if (editing.value?.item) {
        const item = fresh.scenarios.find(row => row.id === editing.value.item.id);
        if (item) edit(item);
        else {
          editing.value = null;
          error.value = text.missing;
        }
      }
    });
  }

  function save(input) {
    return run(async () => {
      const { item } = editing.value;
      if (item && !item.version) throw new Error(text.outdated);
      const saved = await api.saveCaptureScenario({
        ...input, ...(item && { id: item.id, version: item.version }),
      });
      if (!active) return;
      update(saved.id, saved);
      scenarioId.value = saved.id;
      editing.value = null;
      notice.value = saved.id !== initial.value.scenarioId ? text.saved : text.updated;
    });
  }

  function remove() {
    return run(async () => {
      const { id, version } = selected.value;
      if (!version) throw new Error(text.outdated);
      await api.deleteCaptureScenario({ id, version });
      if (!active) return;
      update(id);
      if (scenarioId.value === id) scenarioId.value = initial.value.scenarioId;
      confirming.value = false;
      notice.value = text.removed;
    });
  }

  reload();
  return { catalog, selected, missing, editing, confirming, busy, error, notice, edit, reload, save, remove };
}
