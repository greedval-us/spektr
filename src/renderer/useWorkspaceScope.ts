import type { Access } from './api/types.ts';
import { computed, watch } from 'vue';
import { serverAddress } from '../shared/serverAddress.js';
import { bindMatchTabs } from './features/matches/matchTabStorage.ts';
import { useMatchesStore } from './features/matches/stores/matches.ts';
import { useRulesStore } from './features/rules/stores/rules.ts';
import { useSessionsStore } from './features/sessions/stores/sessions.ts';
import { useSessionTargetsStore } from './features/targets/stores/sessionTargets.ts';
import { useTargetImportStore } from './features/targets/stores/targetImport.ts';
import { useTargetQueueStore } from './features/targets/stores/targetQueue.ts';

export function useWorkspaceScope(readAccess: () => Access | null) {
  const matches = useMatchesStore();
  const sessions = useSessionsStore();
  const rules = useRulesStore();
  const sessionTargets = useSessionTargetsStore();
  const queue = useTargetQueueStore();
  const targetImport = useTargetImportStore();
  const endpoint = computed(() => {
    const access = readAccess();
    return access?.ip ? JSON.stringify(serverAddress(access)) : '';
  });
  watch([endpoint, () => Boolean(readAccess()?.configured)], ([key, authorized], [oldKey], onCleanup) => {
    if (oldKey !== undefined && key !== oldKey) targetImport.reset();
    if (oldKey !== undefined && (key !== oldKey || !authorized)) {
      matches.reset();
      sessions.reset();
      rules.reset(key === oldKey);
      sessionTargets.reset();
      queue.reset();
    }
    if (authorized && key) onCleanup(bindMatchTabs(matches, key));
  }, { immediate: true, flush: 'sync' });
  return endpoint;
}
